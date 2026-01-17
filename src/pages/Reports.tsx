import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { fetchAllReports } from '@/services/userFeedbackService';
import { FeedbackReport } from '@/types/hotspot';
import { toast } from 'sonner';

const Reports = () => {
    const [reports, setReports] = useState<FeedbackReport[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        const loadReports = async () => {
            try {
                const data = await fetchAllReports();
                setReports(data);
            } catch (error) {
                console.error('Failed to load reports:', error);
                toast.error('Failed to load reports');
            } finally {
                setIsLoading(false);
            }
        };

        loadReports();
    }, []);

    return (
        <div className="container mx-auto py-8 px-4">
            <div className="flex items-center gap-4 mb-6">
                <Link to="/">
                    <Button variant="outline" size="icon">
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                </Link>
                <h1 className="text-2xl font-bold font-display">User Reported Queries</h1>
            </div>

            <div className="rounded-md border bg-card">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Date & Time</TableHead>
                            <TableHead>Reporter Name</TableHead>
                            <TableHead>Phone Number</TableHead>
                            <TableHead>Severity</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Location</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            <TableRow>
                                <TableCell colSpan={6} className="h-24 text-center">
                                    <div className="flex justify-center items-center gap-2">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Loading reports...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : reports.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} className="h-24 text-center">
                                    No reports found.
                                </TableCell>
                            </TableRow>
                        ) : (
                            reports.map((report) => (
                                <TableRow
                                    key={report.id || report.timestamp}
                                    className="cursor-pointer hover:bg-muted/80"
                                    onClick={() => navigate(`/?lat=${report.latitude}&lng=${report.longitude}&highlight=${report.id || `user-${report.timestamp}`}`)}
                                >
                                    <TableCell>
                                        {new Date(report.timestamp).toLocaleString()}
                                    </TableCell>
                                    <TableCell>{report.reporterName || '-'}</TableCell>
                                    <TableCell>{report.phoneNumber || '-'}</TableCell>
                                    <TableCell>
                                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${report.severity === 'critical' ? 'bg-destructive/20 text-destructive' :
                                            report.severity === 'high' ? 'bg-orange-500/20 text-orange-600' :
                                                report.severity === 'medium' ? 'bg-yellow-500/20 text-yellow-600' :
                                                    'bg-green-500/20 text-green-600'
                                            }`}>
                                            {report.severity.toUpperCase()}
                                        </span>
                                    </TableCell>
                                    <TableCell className="max-w-xs truncate" title={report.description}>
                                        {report.description || '-'}
                                    </TableCell>
                                    <TableCell>
                                        <div className="text-xs text-muted-foreground">
                                            {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                                        </div>
                                        {report.userLocation && (
                                            <div className="text-xs truncate max-w-[200px]" title={report.userLocation}>
                                                {report.userLocation}
                                            </div>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
};

export default Reports;
