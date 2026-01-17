import os
import tempfile
from datetime import datetime
from typing import List

import numpy as np
import pandas as pd
import rasterio
import requests
import richdem as rd
from elevation import clip
from sklearn.cluster import DBSCAN
from sklearn.preprocessing import MinMaxScaler

from models import Hotspot


class WaterloggingMapper:
    def __init__(self, lat: float, lon: float, radius_km: float = 2):
        self.center_lat = lat
        self.center_lon = lon
        self.radius_km = radius_km
        self.bounds = self._calculate_bounds()
        self.road_points = pd.DataFrame()
        self.risk_points = pd.DataFrame()

    def _calculate_bounds(self):
        lat_per_km = 1 / 111.0
        lon_per_km = 1 / (111.0 * np.cos(np.radians(self.center_lat)))
        return {
            'south': self.center_lat - self.radius_km * lat_per_km,
            'north': self.center_lat + self.radius_km * lat_per_km,
            'west': self.center_lon - self.radius_km * lon_per_km,
            'east': self.center_lon + self.radius_km * lon_per_km
        }

    def download_elevation_data(self):
        self.temp_dir = tempfile.mkdtemp()
        dem_path = os.path.join(self.temp_dir, "dem.tif")

        clip(
            bounds=(
                self.bounds['west'], self.bounds['south'],
                self.bounds['east'], self.bounds['north']
            ),
            output=dem_path,
            product="SRTM3"
        )

        with rasterio.open(dem_path) as src:
            self.dem = src.read(1)
            self.transform = src.transform

    def _normalize(self, arr):
        arr = np.array(arr, dtype=float)
        arr[np.isinf(arr)] = np.nan
        mn, mx = np.nanmin(arr), np.nanmax(arr)
        if mx - mn == 0:
            return np.zeros_like(arr)
        return np.nan_to_num((arr - mn) / (mx - mn))

    def calculate_twi(self):
        dem = rd.rdarray(self.dem, no_data=-9999)
        rd.FillDepressions(dem, in_place=True)
        slope = rd.TerrainAttribute(dem, "slope_riserun")
        slope = np.clip(slope, 0.001, None)
        flow = rd.FlowAccumulation(dem, method="D8")
        twi = np.log((flow + 1) / np.tan(slope))
        self.twi = self._normalize(twi)

    def calculate_depression_depth(self):
        dem = rd.rdarray(self.dem, no_data=-9999)
        filled = dem.copy()
        rd.FillDepressions(filled, in_place=True)
        self.depression = self._normalize(filled - dem)

    def calculate_flatness(self):
        dem = rd.rdarray(self.dem, no_data=-9999)
        slope = rd.TerrainAttribute(dem, "slope_degrees")
        flat = 10 - np.clip(slope, 0, 10)
        self.flatness = self._normalize(flat)

    def calculate_composite_risk(self):
        self.risk_score = (
            0.4 * self.twi +
            0.3 * self.depression +
            0.3 * self.flatness
        )
        self.risk_score = self._normalize(self.risk_score) * 100

    def get_osm_roads(self):
        query = f"""
        [out:json][timeout:60];
        way["highway"]({self.bounds['south']},{self.bounds['west']},
                       {self.bounds['north']},{self.bounds['east']});
        out geom;
        """

        overpass_urls = [
            "https://overpass-api.de/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.nchc.org.tw/api/interpreter",
        ]

        headers = {
            "User-Agent": "water-watcher/1.0"
        }

        for overpass in overpass_urls:
            try:
                response = requests.get(
                    overpass, params={"data": query}, headers=headers, timeout=60
                )
                if response.status_code != 200:
                    continue

                data = response.json()
                pts = []
                if "elements" in data:
                    for el in data["elements"]:
                        if "geometry" in el:
                            road_type = el.get("tags", {}).get("highway", "road")
                            for n in el["geometry"]:
                                pts.append({
                                    "latitude": n["lat"],
                                    "longitude": n["lon"],
                                    "road_type": road_type
                                })
                self.road_points = pd.DataFrame(pts)
                if not self.road_points.empty:
                    return
            except Exception:
                continue

        self.road_points = pd.DataFrame(columns=["latitude", "longitude", "road_type"])

    def extract_risk_points(self):
        records = []

        for _, r in self.road_points.iterrows():
            try:
                row, col = rasterio.transform.rowcol(
                    self.transform, r["longitude"], r["latitude"]
                )
                risk = self.risk_score[row, col]
                records.append({
                    "latitude": r["latitude"],
                    "longitude": r["longitude"],
                    "road_type": r["road_type"],
                    "risk_score": float(risk)
                })
            except Exception:
                continue

        self.risk_points = pd.DataFrame(records)
        return self.risk_points

    def cluster_hotspots(self, eps_m=40, min_points=8):
        coords = self.risk_points[["latitude", "longitude"]].values
        lat_m = 111000
        lon_m = 111000 * np.cos(np.radians(self.center_lat))

        coords_m = np.column_stack([
            coords[:, 0] * lat_m,
            coords[:, 1] * lon_m
        ])

        db = DBSCAN(eps=eps_m, min_samples=min_points).fit(coords_m)
        self.risk_points["cluster_id"] = db.labels_
        clustered = self.risk_points[self.risk_points.cluster_id != -1]

        hotspots = (
            clustered
            .groupby("cluster_id")
            .agg(
                center_lat=("latitude", "mean"),
                center_lon=("longitude", "mean"),
                point_count=("latitude", "count"),
                mean_risk=("risk_score", "mean"),
                max_risk=("risk_score", "max")
            )
            .reset_index()
        )

        scaler = MinMaxScaler()
        hotspots["intensity"] = scaler.fit_transform(
            hotspots[["point_count"]]
        )

        return hotspots

    def run_full_analysis(self):
        self.download_elevation_data()
        self.calculate_twi()
        self.calculate_depression_depth()
        self.calculate_flatness()
        self.calculate_composite_risk()
        self.get_osm_roads()

        if self.road_points.empty:
            return pd.DataFrame()

        road_df = self.extract_risk_points()
        if road_df.empty:
            return pd.DataFrame()

        hotspots = self.cluster_hotspots()
        return hotspots


def _severity_from_risk(risk_score: float) -> str:
    if risk_score >= 80:
        return 'critical'
    if risk_score >= 60:
        return 'high'
    if risk_score >= 35:
        return 'medium'
    return 'low'


def _water_level_from_risk(risk_score: float) -> float:
    return round(10 + (risk_score / 100) * 60, 1)


def analyze_topographic_hotspots(center_lat: float, center_lng: float, radius_km: float) -> List[Hotspot]:
    mapper = WaterloggingMapper(center_lat, center_lng, radius_km=radius_km)
    hotspots_df = mapper.run_full_analysis()

    print(
        f"[topographic] roads={len(mapper.road_points)} "
        f"risk_points={len(mapper.risk_points)} "
        f"clusters={0 if hotspots_df is None else len(hotspots_df)}"
    )

    if not hotspots_df.empty:
        hotspots_df = hotspots_df.replace([np.inf, -np.inf], np.nan)
        hotspots_df = hotspots_df.dropna(subset=["center_lat", "center_lon", "mean_risk"])
        # Keep only top hotspots to avoid UI overload
        hotspots_df = hotspots_df.sort_values("mean_risk", ascending=False).head(250)

    if hotspots_df.empty:
        # Fallback: if clustering yields no hotspots but we have risk points,
        # return top risk points as individual hotspots so the UI can render.
        if not mapper.risk_points.empty:
            now = datetime.utcnow().isoformat()
            top_points = (
                mapper.risk_points
                .replace([np.inf, -np.inf], np.nan)
                .dropna(subset=["latitude", "longitude", "risk_score"])
                .sort_values("risk_score", ascending=False)
                .head(15)
            )
            fallback: List[Hotspot] = []
            for idx, row in top_points.iterrows():
                risk_score = float(row["risk_score"])
                fallback.append(
                    Hotspot(
                        id=f"topo-point-{idx}",
                        latitude=float(row["latitude"]),
                        longitude=float(row["longitude"]),
                        severity=_severity_from_risk(risk_score),
                        waterLevel=_water_level_from_risk(risk_score),
                        reportedAt=now,
                        reportCount=1,
                        source="topographic",
                        riskScore=risk_score,
                    )
                )
            return fallback
        return []

    now = datetime.utcnow().isoformat()
    hotspots: List[Hotspot] = []
    for _, row in hotspots_df.iterrows():
        risk_score = float(row["mean_risk"])
        hotspots.append(
            Hotspot(
                id=f"topo-{int(row['cluster_id'])}",
                latitude=float(row["center_lat"]),
                longitude=float(row["center_lon"]),
                severity=_severity_from_risk(risk_score),
                waterLevel=_water_level_from_risk(risk_score),
                reportedAt=now,
                reportCount=int(row["point_count"]),
                source="topographic",
                riskScore=risk_score,
            )
        )

    return hotspots
