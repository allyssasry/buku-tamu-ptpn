<?php

namespace App\Http\Controllers;

use App\Models\Area;
use App\Models\Guest;
use App\Models\SecurityLog;
use App\Services\FileStorageService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function index(Request $request)
    {
        $todayCarbon = Carbon::today();
        $today = $todayCarbon->toDateString();
        $weekStartCarbon = Carbon::now()->startOfWeek();
        $weekEndCarbon = Carbon::now()->endOfWeek();
        $startOfMonthCarbon = Carbon::now()->startOfMonth();
        $currentYm = Carbon::now()->format('Y-m');
        $scheme = ($request->isSecure() || $request->header('x-forwarded-proto') === 'https' || str_contains($request->getHttpHost(), 'vercel.app')) ? 'https' : $request->getScheme();
        $baseUrl = $scheme . '://' . $request->getHttpHost() . '/api';

        $indMonthsFull = [
            '01' => 'Januari', '02' => 'Februari', '03' => 'Maret', '04' => 'April',
            '05' => 'Mei', '06' => 'Juni', '07' => 'Juli', '08' => 'Agustus',
            '09' => 'September', '10' => 'Oktober', '11' => 'November', '12' => 'Desember',
        ];
        $indMonthsShort = [
            '01' => 'Jan', '02' => 'Feb', '03' => 'Mar', '04' => 'Apr',
            '05' => 'Mei', '06' => 'Jun', '07' => 'Jul', '08' => 'Agu',
            '09' => 'Sep', '10' => 'Okt', '11' => 'Nov', '12' => 'Des',
        ];
        $formatIndMonth = function (string $ym, bool $short = false) use ($indMonthsFull, $indMonthsShort): string {
            [$y, $m] = explode('-', $ym);
            $name = ($short ? ($indMonthsShort[$m] ?? $m) : ($indMonthsFull[$m] ?? $m));
            return "{$name} {$y}";
        };

        $reqMonth = trim((string) $request->input('month', ''));
        $reqPeriod = trim((string) $request->input('period', 'all'));
        $activeMonthValue = null;
        $periodStart = null;
        $periodEnd = null;
        $activePeriodKey = 'all';

        if (preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $reqMonth)) {
            $parsedMonth = Carbon::createFromFormat('Y-m', $reqMonth);
            $periodStart = (clone $parsedMonth)->startOfMonth();
            $periodEnd = (clone $parsedMonth)->endOfMonth();
            $activeMonthValue = $reqMonth;
            $activePeriodKey = 'custom_month';
        } elseif ($reqPeriod === 'today') {
            $periodStart = Carbon::today();
            $periodEnd = Carbon::now()->endOfDay();
            $activePeriodKey = 'today';
        } elseif ($reqPeriod === 'week') {
            $periodStart = Carbon::now()->startOfWeek();
            $periodEnd = Carbon::now()->endOfWeek();
            $activePeriodKey = 'week';
        } elseif ($reqPeriod === 'month') {
            $periodStart = Carbon::now()->startOfMonth();
            $periodEnd = Carbon::now()->endOfMonth();
            $activePeriodKey = 'month';
            $activeMonthValue = $currentYm;
        }

        // Single lightweight scan of guests metadata (no base64 blobs) to compute ALL KPIs, breakdowns, trends, & monthly summaries
        $allGuestDivRows = DB::table('guests')
            ->select('institution', 'destination_division', 'destination_floor', 'status', 'submitted_at', 'meeting_with', 'category')
            ->get();

        // 19 Official Divisions & Directors requested by user
        $officialDivisions = [
            'Direktur SDM dan Umum',
            'Direktur Keuangan dan Manajemen Risiko',
            'Direktur Aset',
            'Direktur Produksi dan Pengembangan',
            'Direktur Bisnis',
            'Divisi Akuntansi dan Perpajakan',
            'Divisi Aneka Tanaman',
            'Divisi Hubungan Kelembagaan dan Hukum',
            'Divisi Manajemen Risiko',
            'Divisi Keuangan Strategis dan Anggaran',
            'Divisi Kelapa Sawit dan Karet',
            'Divisi Manajemen Aset',
            'Divisi Strategi dan Pengembangan SDM',
            'Divisi Operasional SDM',
            'Divisi Pengadaan dan Umum',
            'PMO Pengembangan Komoditi dan Hilirisasi',
            'Divisi Transformasi Digital',
            'Divisi Pemasaran dan Penjualan',
            'Divisi Strategi dan Manajemen Kinerja Korporasi',
        ];

        $divisionStats = [];
        foreach ($officialDivisions as $div) {
            $divisionStats[$div] = [
                'division' => $div,
                'is_direksi' => str_starts_with($div, 'Direktur'),
                'total' => 0,
                'currently_in' => 0,
                'today' => 0,
                'this_month' => 0,
                'floors' => [],
            ];
        }

        // Helper to match a guest's destination_division or meeting_with to one of the 19 official divisions
        $mapToOfficialDivision = function ($destDiv, $meetingWith) use ($officialDivisions) {
            $destTrim = trim($destDiv ?? '');
            $meetTrim = trim($meetingWith ?? '');

            // 1. Direct exact match
            foreach ($officialDivisions as $od) {
                if (strcasecmp($destTrim, $od) === 0) {
                    return $od;
                }
            }

            // 2. Match specific Direktur
            if (str_contains(strtolower($destTrim), 'sdm') && (str_contains(strtolower($destTrim), 'direkt') || str_contains(strtolower($meetTrim), 'direkt'))) {
                return 'Direktur SDM dan Umum';
            }
            if (str_contains(strtolower($destTrim), 'keuangan') && (str_contains(strtolower($destTrim), 'direkt') || str_contains(strtolower($meetTrim), 'direkt'))) {
                return 'Direktur Keuangan dan Manajemen Risiko';
            }
            if (str_contains(strtolower($destTrim), 'aset') && (str_contains(strtolower($destTrim), 'direkt') || str_contains(strtolower($meetTrim), 'direkt'))) {
                return 'Direktur Aset';
            }
            if ((str_contains(strtolower($destTrim), 'produksi') || str_contains(strtolower($destTrim), 'pengembangan')) && (str_contains(strtolower($destTrim), 'direkt') || str_contains(strtolower($meetTrim), 'direkt'))) {
                return 'Direktur Produksi dan Pengembangan';
            }
            if (str_contains(strtolower($destTrim), 'bisnis') && (str_contains(strtolower($destTrim), 'direkt') || str_contains(strtolower($meetTrim), 'direkt'))) {
                return 'Direktur Bisnis';
            }

            // 3. Match divisions keywords
            $lookupMap = [
                'akuntansi' => 'Divisi Akuntansi dan Perpajakan',
                'pajak' => 'Divisi Akuntansi dan Perpajakan',
                'aneka tanaman' => 'Divisi Aneka Tanaman',
                'hukum' => 'Divisi Hubungan Kelembagaan dan Hukum',
                'legal' => 'Divisi Hubungan Kelembagaan dan Hukum',
                'kelembagaan' => 'Divisi Hubungan Kelembagaan dan Hukum',
                'manajemen risiko' => 'Divisi Manajemen Risiko',
                'keuangan strategis' => 'Divisi Keuangan Strategis dan Anggaran',
                'anggaran' => 'Divisi Keuangan Strategis dan Anggaran',
                'keuangan' => 'Divisi Keuangan Strategis dan Anggaran',
                'sawit' => 'Divisi Kelapa Sawit dan Karet',
                'karet' => 'Divisi Kelapa Sawit dan Karet',
                'manajemen aset' => 'Divisi Manajemen Aset',
                'strategi dan pengembangan sdm' => 'Divisi Strategi dan Pengembangan SDM',
                'strategi sdm' => 'Divisi Strategi dan Pengembangan SDM',
                'operasional sdm' => 'Divisi Operasional SDM',
                'human capital' => 'Divisi Operasional SDM',
                'operasional' => 'Divisi Operasional SDM',
                'pengadaan' => 'Divisi Pengadaan dan Umum',
                'umum' => 'Divisi Pengadaan dan Umum',
                'pmo' => 'PMO Pengembangan Komoditi dan Hilirisasi',
                'komoditi' => 'PMO Pengembangan Komoditi dan Hilirisasi',
                'hilirisasi' => 'PMO Pengembangan Komoditi dan Hilirisasi',
                'transformasi' => 'Divisi Transformasi Digital',
                'digital' => 'Divisi Transformasi Digital',
                'it infrastructure' => 'Divisi Transformasi Digital',
                'it' => 'Divisi Transformasi Digital',
                'ti' => 'Divisi Transformasi Digital',
                'pemasaran' => 'Divisi Pemasaran dan Penjualan',
                'penjualan' => 'Divisi Pemasaran dan Penjualan',
                'kinerja' => 'Divisi Strategi dan Manajemen Kinerja Korporasi',
            ];

            $lower = strtolower($destTrim);
            foreach ($lookupMap as $keyword => $targetOfficial) {
                if (str_contains($lower, $keyword)) {
                    return $targetOfficial;
                }
            }

            // Check if matches generic 'direksi'
            if (str_contains($lower, 'direks')) {
                return 'Direktur SDM dan Umum';
            }

            return $destTrim ?: 'Divisi Pengadaan dan Umum';
        };

        $floorCountsByDiv = [];
        $guestSummaryMap = [
            'total_all' => 0,
            'today' => 0,
            'this_week' => 0,
            'this_month' => 0,
            'currently_in' => 0,
            'tamu_today' => 0,
            'tamu_week' => 0,
            'total_tamu_month' => 0,
            'tamu_all' => 0,
            'magang_today' => 0,
            'magang_week' => 0,
            'magang_currently_in' => 0,
            'total_magang_month' => 0,
            'magang_all' => 0,
            'vendor_today' => 0,
            'vendor_this_week' => 0,
            'vendor_this_month' => 0,
            'vendor_currently_in' => 0,
            'vendor_total' => 0,
        ];
        $institutionsSet = [];
        $guestStatusCounts = [];
        $rawFloorTotals = [];
        $floorMonitoringMap = [];
        $floorDivisionCounts = [];

        $dailyTrendMap = [];
        $sevenDaysTrend = [];
        for ($i = 6; $i >= 0; $i--) {
            $d = Carbon::today()->subDays($i);
            $ymd = $d->format('Y-m-d');
            $dailyTrendMap[$ymd] = [
                'date' => $ymd,
                'label' => $d->translatedFormat('d M'),
                'count' => 0,
            ];
        }

        $weeklyBuckets = [];
        for ($w = 3; $w >= 0; $w--) {
            $wStart = Carbon::now()->startOfWeek()->subWeeks($w);
            $wEnd = (clone $wStart)->endOfWeek();
            $weeklyBuckets[] = [
                'start' => $wStart,
                'end' => $wEnd,
                'label' => $wStart->format('d/m'),
                'count' => 0,
            ];
        }

        $monthlyBuckets = [];
        for ($m = 5; $m >= 0; $m--) {
            $mDate = Carbon::today()->startOfMonth()->subMonths($m);
            $monthlyBuckets[$mDate->format('Y-m')] = [
                'label' => $mDate->translatedFormat('M y'),
                'count' => 0,
            ];
        }

        $initBucket = function (string $key, ?string $monthVal, string $label, string $shortLabel): array {
            return [
                'key' => $key,
                'month' => $monthVal,
                'label' => $label,
                'short_label' => $shortLabel,
                'total' => 0,
                'tamu' => 0,
                'magang' => 0,
                'vendor' => 0,
                'tamu_active' => 0,
                'magang_active' => 0,
                'vendor_active' => 0,
                'by_status' => [],
                'floors' => [],
                'divisions' => [],
            ];
        };

        $summaryBuckets = [
            'all' => $initBucket('all', null, 'Semua Waktu', 'Semua'),
            'today' => $initBucket('today', null, 'Hari Ini', 'Hari Ini'),
            'week' => $initBucket('week', null, 'Minggu Ini', 'Minggu Ini'),
            'month' => $initBucket('month', $currentYm, 'Bulan Ini (' . $formatIndMonth($currentYm) . ')', $formatIndMonth($currentYm, true)),
            "custom:{$currentYm}" => $initBucket("custom:{$currentYm}", $currentYm, $formatIndMonth($currentYm), $formatIndMonth($currentYm, true)),
        ];
        $monthBucketsCounts = [$currentYm => 0];

        $addToBucket = function (array &$bucket, object $row, string $mappedDiv): void {
            $bucket['total']++;
            $catKey = ($row->category === 'magang' || $row->category === 'vendor') ? $row->category : 'tamu';
            $bucket[$catKey]++;
            if ($row->status === 'Sedang Berkunjung') {
                $bucket["{$catKey}_active"]++;
            }
            $st = $row->status ?: 'Menunggu Verifikasi';
            $bucket['by_status'][$st] = ($bucket['by_status'][$st] ?? 0) + 1;

            $rawFl = trim((string) ($row->destination_floor ?? ''));
            $fl = ($rawFl !== '' && $rawFl !== '-' && $rawFl !== 'Lantai Penempatan' && $rawFl !== 'Belum Ditentukan')
                ? $rawFl
                : 'Belum Ditentukan';
            $bucket['floors'][$fl] = ($bucket['floors'][$fl] ?? 0) + 1;
            $bucket['divisions'][$mappedDiv] = ($bucket['divisions'][$mappedDiv] ?? 0) + 1;
        };

        foreach ($allGuestDivRows as $row) {
            $mapped = $mapToOfficialDivision($row->destination_division, $row->meeting_with);
            $catKey = ($row->category === 'magang' || $row->category === 'vendor') ? $row->category : 'tamu';
            $st = $row->status ?: 'Menunggu Verifikasi';
            $isActive = ($row->status === 'Sedang Berkunjung');

            $guestSummaryMap['total_all']++;
            $guestStatusCounts[$st] = ($guestStatusCounts[$st] ?? 0) + 1;
            if (!empty($row->institution)) {
                $institutionsSet[strtolower(trim($row->institution))] = true;
            }

            if ($catKey === 'tamu') $guestSummaryMap['tamu_all']++;
            elseif ($catKey === 'magang') $guestSummaryMap['magang_all']++;
            else $guestSummaryMap['vendor_total']++;

            if ($isActive) {
                $guestSummaryMap['currently_in']++;
                if ($catKey === 'magang') $guestSummaryMap['magang_currently_in']++;
                elseif ($catKey === 'vendor') $guestSummaryMap['vendor_currently_in']++;
            }

            if (!isset($divisionStats[$mapped])) {
                $divisionStats[$mapped] = [
                    'division' => $mapped,
                    'is_direksi' => str_starts_with($mapped, 'Direktur'),
                    'total' => 0,
                    'currently_in' => 0,
                    'today' => 0,
                    'this_month' => 0,
                    'floors' => [],
                ];
            }
            $divisionStats[$mapped]['total']++;
            if ($isActive) {
                $divisionStats[$mapped]['currently_in']++;
            }

            $addToBucket($summaryBuckets['all'], $row, $mapped);

            $rawFloorClean = trim((string) ($row->destination_floor ?? ''));
            $isUnassignedFloor = ($rawFloorClean === '' || $rawFloorClean === '-' || $rawFloorClean === 'Lantai Penempatan' || $rawFloorClean === 'Belum Ditentukan');
            $rawFloorKey = $isUnassignedFloor ? 'Belum Ditentukan' : $rawFloorClean;
            $rawFloorTotals[$rawFloorKey] = ($rawFloorTotals[$rawFloorKey] ?? 0) + 1;

            $submittedDt = $row->submitted_at ? Carbon::parse($row->submitted_at) : null;
            $isToday = false;
            $isThisMonth = false;
            $isThisWeek = false;

            if ($submittedDt) {
                $ym = $submittedDt->format('Y-m');
                $ymd = $submittedDt->format('Y-m-d');
                $monthBucketsCounts[$ym] = ($monthBucketsCounts[$ym] ?? 0) + 1;

                $customKey = "custom:{$ym}";
                if (!isset($summaryBuckets[$customKey])) {
                    $summaryBuckets[$customKey] = $initBucket($customKey, $ym, $formatIndMonth($ym), $formatIndMonth($ym, true));
                }
                $addToBucket($summaryBuckets[$customKey], $row, $mapped);

                if (isset($dailyTrendMap[$ymd])) {
                    $dailyTrendMap[$ymd]['count']++;
                }
                if (isset($monthlyBuckets[$ym])) {
                    $monthlyBuckets[$ym]['count']++;
                }
                foreach ($weeklyBuckets as &$wb) {
                    if ($submittedDt->betweenIncluded($wb['start'], $wb['end'])) {
                        $wb['count']++;
                        break;
                    }
                }
                unset($wb);

                if ($submittedDt->isSameDay($todayCarbon)) {
                    $isToday = true;
                    $guestSummaryMap['today']++;
                    if ($catKey === 'tamu') $guestSummaryMap['tamu_today']++;
                    elseif ($catKey === 'magang') $guestSummaryMap['magang_today']++;
                    else $guestSummaryMap['vendor_today']++;

                    $divisionStats[$mapped]['today']++;
                    $addToBucket($summaryBuckets['today'], $row, $mapped);
                }
                if ($submittedDt->betweenIncluded($weekStartCarbon, $weekEndCarbon)) {
                    $isThisWeek = true;
                    $guestSummaryMap['this_week']++;
                    if ($catKey === 'tamu') $guestSummaryMap['tamu_week']++;
                    elseif ($catKey === 'magang') $guestSummaryMap['magang_week']++;
                    else $guestSummaryMap['vendor_this_week']++;

                    $addToBucket($summaryBuckets['week'], $row, $mapped);
                }
                if ($submittedDt->gte($startOfMonthCarbon)) {
                    $isThisMonth = true;
                    $guestSummaryMap['this_month']++;
                    if ($catKey === 'tamu') $guestSummaryMap['total_tamu_month']++;
                    elseif ($catKey === 'magang') $guestSummaryMap['total_magang_month']++;
                    else $guestSummaryMap['vendor_this_month']++;

                    $divisionStats[$mapped]['this_month']++;
                }
                if ($ym === $currentYm) {
                    $addToBucket($summaryBuckets['month'], $row, $mapped);
                }
            }

            if (!$isUnassignedFloor) {
                $fl = $rawFloorClean;
                if (!isset($floorCountsByDiv[$mapped])) {
                    $floorCountsByDiv[$mapped] = [];
                }
                $floorCountsByDiv[$mapped][$fl] = ($floorCountsByDiv[$mapped][$fl] ?? 0) + 1;

                if (!isset($floorMonitoringMap[$fl])) {
                    $floorMonitoringMap[$fl] = [
                        'floor' => $fl,
                        'total' => 0,
                        'currently_in' => 0,
                        'today' => 0,
                        'this_month' => 0,
                        'magang_count' => 0,
                        'divisions' => [],
                    ];
                }
                $floorMonitoringMap[$fl]['total']++;
                if ($isActive) $floorMonitoringMap[$fl]['currently_in']++;
                if ($isToday) $floorMonitoringMap[$fl]['today']++;
                if ($isThisMonth) $floorMonitoringMap[$fl]['this_month']++;
                if ($catKey === 'magang') $floorMonitoringMap[$fl]['magang_count']++;

                if (!isset($floorDivisionCounts[$fl][$mapped])) {
                    $floorDivisionCounts[$fl][$mapped] = ['division' => $mapped, 'total' => 0, 'currently_in' => 0];
                }
                $floorDivisionCounts[$fl][$mapped]['total']++;
                if ($isActive) $floorDivisionCounts[$fl][$mapped]['currently_in']++;
            }
        }

        $guestSummaryMap['total_institutions'] = count($institutionsSet);
        $guestSummary = (object) $guestSummaryMap;

        arsort($rawFloorTotals);
        $visitsByFloor = collect($rawFloorTotals)->map(fn ($cnt, $fl) => ['floor' => $fl, 'count' => (int) $cnt])->values();

        foreach ($floorMonitoringMap as $flName => &$flItem) {
            $divs = array_values($floorDivisionCounts[$flName] ?? []);
            usort($divs, fn ($a, $b) => $b['total'] <=> $a['total']);
            $flItem['divisions'] = $divs;
        }
        unset($flItem);

        $floorMonitoring = collect($floorMonitoringMap)
            ->sortByDesc(fn ($f) => ($f['currently_in'] * 100000) + $f['total'])
            ->values();

        $findFloorData = function ($pattern, $label) use ($floorMonitoring) {
            $match = $floorMonitoring->first(fn ($f) => str_contains(strtolower($f['floor']), strtolower($pattern)));
            return $match ?: [
                'floor' => $label,
                'total' => 0,
                'currently_in' => 0,
                'today' => 0,
                'this_month' => 0,
                'magang_count' => 0,
                'divisions' => [],
            ];
        };

        $keyFloors = [
            'floor_11' => $findFloorData('11', 'Lantai 11'),
            'floor_15' => $findFloorData('15', 'Lantai 15'),
            'floor_16' => $findFloorData('16', 'Lantai 16 (Rooftop)'),
        ];

        $sevenDaysTrend = array_values($dailyTrendMap);
        $weeklyTrend = array_map(fn ($wb) => ['label' => $wb['label'], 'count' => $wb['count']], $weeklyBuckets);
        $monthlyTrend = array_values($monthlyBuckets);

        krsort($monthBucketsCounts);
        $availableMonths = [];
        foreach ($monthBucketsCounts as $ym => $cnt) {
            $availableMonths[] = [
                'value' => $ym,
                'label' => $formatIndMonth($ym, false),
                'short_label' => $formatIndMonth($ym, true),
                'count' => (int) $cnt,
            ];
        }

        $periodSummaries = [];
        foreach ($summaryBuckets as $bKey => $b) {
            $floorsAssoc = $b['floors'];
            arsort($floorsAssoc);
            $byFloorList = [];
            foreach ($floorsAssoc as $fl => $cnt) {
                $byFloorList[] = ['floor' => $fl, 'count' => (int) $cnt];
            }

            $divsAssoc = $b['divisions'];
            arsort($divsAssoc);
            $byDivList = [];
            foreach ($divsAssoc as $dv => $cnt) {
                $byDivList[] = ['division' => $dv, 'count' => (int) $cnt];
            }

            $periodSummaries[$bKey] = [
                'key' => $b['key'],
                'month' => $b['month'],
                'label' => $b['label'],
                'short_label' => $b['short_label'],
                'total' => $b['total'],
                'tamu' => $b['tamu'],
                'magang' => $b['magang'],
                'vendor' => $b['vendor'],
                'tamu_active' => $b['tamu_active'],
                'magang_active' => $b['magang_active'],
                'vendor_active' => $b['vendor_active'],
                'by_status' => $b['by_status'],
                'by_floor' => $byFloorList,
                'by_division' => $byDivList,
            ];
        }

        $selectedSummaryKey = ($activePeriodKey === 'custom_month' && $activeMonthValue)
            ? "custom:{$activeMonthValue}"
            : $activePeriodKey;
        $activeSummary = $periodSummaries[$selectedSummaryKey] ?? $periodSummaries['all'];

        // Attach floor breakdown
        foreach ($divisionStats as $divName => &$stat) {
            $floorsList = [];
            if (isset($floorCountsByDiv[$divName])) {
                foreach ($floorCountsByDiv[$divName] as $flName => $flCount) {
                    $floorsList[] = [
                        'floor' => $flName,
                        'total' => $flCount,
                    ];
                }
            }
            $stat['floors'] = $floorsList;
        }
        unset($stat);

        // Sort so all 19 official divisions appear in user's specified order
        $orderedDivisionMonitoring = [];
        foreach ($officialDivisions as $od) {
            if (isset($divisionStats[$od])) {
                $orderedDivisionMonitoring[] = $divisionStats[$od];
                unset($divisionStats[$od]);
            }
        }
        foreach ($divisionStats as $remaining) {
            $orderedDivisionMonitoring[] = $remaining;
        }

        $divisionMonitoring = $orderedDivisionMonitoring;

        // Top divisions mapped strictly onto official division names sorted by visit count
        $mappedByDivision = collect($divisionMonitoring)
            ->filter(fn ($d) => ($d['total'] ?? 0) > 0)
            ->sortByDesc('total')
            ->values()
            ->map(fn ($d) => [
                'division' => $d['division'],
                'count' => (int) $d['total'],
            ])
            ->all();

        // Calculate Direksi group aggregate (sum of all 5 Direktur)
        $direksiTotal = 0;
        $direksiCurrent = 0;
        $direksiToday = 0;
        $direksiMonth = 0;
        foreach ($divisionMonitoring as $item) {
            if ($item['is_direksi']) {
                $direksiTotal += $item['total'];
                $direksiCurrent += $item['currently_in'];
                $direksiToday += $item['today'];
                $direksiMonth += $item['this_month'];
            }
        }

        // Helper to find division data from ordered list
        $getDivStat = function ($divName) use ($orderedDivisionMonitoring) {
            foreach ($orderedDivisionMonitoring as $dm) {
                if ($dm['division'] === $divName) {
                    return $dm;
                }
            }
            return ['total' => 0, 'currently_in' => 0, 'today' => 0, 'this_month' => 0];
        };

        $tiStat = $getDivStat('Divisi Transformasi Digital');
        $keuStat = $getDivStat('Divisi Keuangan Strategis dan Anggaran');
        $pengadaanStat = $getDivStat('Divisi Pengadaan dan Umum');

        $keyDivisions = [
            'direksi' => [
                'division' => 'Jajaran Direksi (5 Direktur)',
                'total' => $direksiTotal,
                'currently_in' => $direksiCurrent,
                'today' => $direksiToday,
                'this_month' => $direksiMonth,
            ],
            'ti' => [
                'division' => 'Divisi Transformasi Digital',
                'total' => (int) ($tiStat['total'] ?? 0),
                'currently_in' => (int) ($tiStat['currently_in'] ?? 0),
                'today' => (int) ($tiStat['today'] ?? 0),
                'this_month' => (int) ($tiStat['this_month'] ?? 0),
            ],
            'keuangan' => [
                'division' => 'Divisi Keuangan Strategis dan Anggaran',
                'total' => (int) ($keuStat['total'] ?? 0),
                'currently_in' => (int) ($keuStat['currently_in'] ?? 0),
                'today' => (int) ($keuStat['today'] ?? 0),
                'this_month' => (int) ($keuStat['this_month'] ?? 0),
            ],
            'pengadaan' => [
                'division' => 'Divisi Pengadaan dan Umum',
                'total' => (int) ($pengadaanStat['total'] ?? 0),
                'currently_in' => (int) ($pengadaanStat['currently_in'] ?? 0),
                'today' => (int) ($pengadaanStat['today'] ?? 0),
                'this_month' => (int) ($pengadaanStat['this_month'] ?? 0),
            ],
        ];

        // 2. Security Metrics (single lightweight scan for counts + single JOIN query for latest 5)
        $allSecLogs = DB::table('security_logs')
            ->select(['area_id', 'status', 'checked_at'])
            ->get();

        $totalChecksLegacy = $allSecLogs->count();
        $checksTodayLegacy = 0;
        $totalAman = 0;
        $totalPerluPerhatian = 0;
        $totalInsiden = 0;
        $todayAman = 0;
        $todayPerluPerhatian = 0;
        $todayInsiden = 0;
        $periodLegacyChecks = 0;
        $legacyCheckedAreaIds = [];

        foreach ($allSecLogs as $sl) {
            $slDt = $sl->checked_at ? Carbon::parse($sl->checked_at) : null;
            $isTodayLog = $slDt && $slDt->isSameDay($todayCarbon);

            if ($sl->status === 'Aman') $totalAman++;
            elseif ($sl->status === 'Perlu Perhatian') $totalPerluPerhatian++;
            elseif ($sl->status === 'Insiden') $totalInsiden++;

            if ($isTodayLog) {
                $checksTodayLegacy++;
                if (!empty($sl->area_id)) {
                    $legacyCheckedAreaIds[] = $sl->area_id;
                }
                if ($sl->status === 'Aman') $todayAman++;
                elseif ($sl->status === 'Perlu Perhatian') $todayPerluPerhatian++;
                elseif ($sl->status === 'Insiden') $todayInsiden++;
            }

            if ($periodStart !== null && $periodEnd !== null && $slDt && $slDt->betweenIncluded($periodStart, $periodEnd)) {
                $periodLegacyChecks++;
            }
        }
        if ($periodStart === null) {
            $periodLegacyChecks = $totalChecksLegacy;
        }

        $secSummary = (object) [
            'total_checks' => $totalChecksLegacy,
            'checks_today' => $checksTodayLegacy,
            'total_aman' => $totalAman,
            'total_perlu_perhatian' => $totalPerluPerhatian,
            'total_insiden' => $totalInsiden,
            'today_aman' => $todayAman,
            'today_perlu_perhatian' => $todayPerluPerhatian,
            'today_insiden' => $todayInsiden,
        ];

        $activeAreas = DB::table('areas')->where('active', 1)->select(['id', 'name', 'floor'])->get();
        $totalActiveAreasCount = $activeAreas->count();
        $activeAreaIdSet = [];
        $activeAreaByFloorName = [];
        $activeAreaByName = [];
        foreach ($activeAreas as $aa) {
            $activeAreaIdSet[(int) $aa->id] = true;
            $flKey = strtolower(trim((string) ($aa->floor ?? '')));
            $nmKey = strtolower(trim((string) ($aa->name ?? '')));
            if ($nmKey !== '') {
                $activeAreaByFloorName["{$flKey}|{$nmKey}"] = (int) $aa->id;
                if (!isset($activeAreaByName[$nmKey])) {
                    $activeAreaByName[$nmKey] = (int) $aa->id;
                }
            }
        }
        $legacyCheckedAreaIds = array_values(array_filter(
            $legacyCheckedAreaIds,
            fn ($aid) => isset($activeAreaIdSet[(int) $aid])
        ));

        $checklistChecksToday = 0;
        $checklistCheckedAreaIds = [];
        $activeSessionsCount = 0;
        $periodChecklistChecks = 0;
        $totalChecklistChecksAll = 0;
        try {
            $activeSessionsCount = DB::table('security_check_sessions')
                ->where('status', 'Sedang Berjalan')
                ->count();
        } catch (\Throwable $e) {
            $activeSessionsCount = 0;
        }
        try {
            $checkedItemsRows = DB::table('security_check_items as ci')
                ->leftJoin('security_check_sessions as cs', 'cs.id', '=', 'ci.session_id')
                ->where('ci.is_checked', 1)
                ->select(['ci.area_id', 'ci.location_name', 'ci.checked_at', 'cs.floor as session_floor'])
                ->get();
            $totalChecklistChecksAll = $checkedItemsRows->count();
            foreach ($checkedItemsRows as $ci) {
                $ciDt = $ci->checked_at ? Carbon::parse($ci->checked_at) : null;
                if ($ciDt && $ciDt->isSameDay($todayCarbon)) {
                    $checklistChecksToday++;
                    $resolvedAreaId = null;
                    if (!empty($ci->area_id) && isset($activeAreaIdSet[(int) $ci->area_id])) {
                        $resolvedAreaId = (int) $ci->area_id;
                    } else {
                        $flKey = strtolower(trim((string) ($ci->session_floor ?? '')));
                        $nmKey = strtolower(trim((string) ($ci->location_name ?? '')));
                        $resolvedAreaId = $activeAreaByFloorName["{$flKey}|{$nmKey}"] ?? ($activeAreaByName[$nmKey] ?? null);
                    }
                    if ($resolvedAreaId !== null) {
                        $checklistCheckedAreaIds[] = $resolvedAreaId;
                    }
                }
                if ($periodStart === null || ($ciDt && $ciDt->betweenIncluded($periodStart, $periodEnd))) {
                    $periodChecklistChecks++;
                }
            }
        } catch (\Throwable $e) {
            $totalChecklistChecksAll = 0;
        }

        $periodChecksCount = (int) $periodLegacyChecks + (int) $periodChecklistChecks;
        $totalChecksAll = (int) $totalChecksLegacy + (int) $totalChecklistChecksAll;

        $checkedAreasCount = count(array_unique(array_merge($legacyCheckedAreaIds, $checklistCheckedAreaIds)));
        $uncheckedAreasCount = max(0, $totalActiveAreasCount - $checkedAreasCount);

        // Recent guests (strictly NO base64 blob columns fetched over the wire!)
        $recentGuests = Guest::select([
                'id', 'name', 'institution', 'position', 'category', 'card_number',
                'identity_type', 'identity_number', 'notes',
                'purpose', 'work_order_number', 'items_brought_in', 'items_brought_out',
                'meeting_with', 'destination_division', 'destination_floor',
                'status', 'submitted_at', 'check_in_at',
                DB::raw("CASE WHEN identity_photo IS NOT NULL AND identity_photo != '' THEN 1 ELSE 0 END as has_identity_photo"),
                DB::raw("CASE WHEN guest_photo IS NOT NULL AND guest_photo != '' THEN 1 ELSE 0 END as has_guest_photo"),
                DB::raw("CASE WHEN work_order_document IS NOT NULL AND work_order_document != '' THEN 1 ELSE 0 END as has_work_order_document"),
            ])
            ->latest('submitted_at')
            ->take(5)
            ->get()
            ->map(function ($g) use ($baseUrl) {
                $g->identity_photo_url = $g->has_identity_photo ? "$baseUrl/guests/{$g->id}/identity-photo" : null;
                $g->guest_photo_url = $g->has_guest_photo ? "$baseUrl/guests/{$g->id}/photo" : null;
                $g->has_work_order_document = (bool) $g->has_work_order_document;
                return $g;
            });

        // Recent security checks (single LEFT JOIN query, NO base64 photo column!)
        $recentSecurityLogs = DB::table('security_logs as sl')
            ->leftJoin('users as u', 'sl.security_id', '=', 'u.id')
            ->leftJoin('areas as a', 'sl.area_id', '=', 'a.id')
            ->leftJoin('buildings as b', 'a.building_id', '=', 'b.id')
            ->select([
                'sl.id', 'sl.security_id', 'sl.area_id', 'sl.status', 'sl.description', 'sl.notes', 'sl.checked_at',
                DB::raw("CASE WHEN sl.photo IS NOT NULL AND sl.photo != '' THEN 1 ELSE 0 END as has_photo"),
                'u.name as security_name',
                'a.name as area_name',
                'a.floor as area_floor',
                'a.building_id as area_building_id',
                'b.name as building_name',
            ])
            ->orderByDesc('sl.checked_at')
            ->limit(5)
            ->get()
            ->map(function ($l) use ($baseUrl) {
                return [
                    'id' => $l->id,
                    'security_id' => $l->security_id,
                    'area_id' => $l->area_id,
                    'status' => $l->status,
                    'description' => $l->description,
                    'notes' => $l->notes,
                    'checked_at' => $l->checked_at,
                    'has_photo' => (bool) $l->has_photo,
                    'photo_url' => $l->has_photo ? "$baseUrl/security-logs/{$l->id}/photo" : null,
                    'security' => $l->security_name ? [
                        'id' => $l->security_id,
                        'name' => $l->security_name,
                    ] : null,
                    'area' => $l->area_name ? [
                        'id' => $l->area_id,
                        'name' => $l->area_name,
                        'floor' => $l->area_floor,
                        'building_id' => $l->area_building_id,
                        'building' => $l->building_name ? [
                            'id' => $l->area_building_id,
                            'name' => $l->building_name,
                        ] : null,
                    ] : null,
                ];
            });

        return response()->json([
            'guest_stats' => [
                'total_all' => (int) ($guestSummary->total_all ?? 0),
                'today' => (int) ($guestSummary->today ?? 0),
                'this_week' => (int) ($guestSummary->this_week ?? 0),
                'this_month' => (int) ($guestSummary->this_month ?? 0),
                'currently_in' => (int) ($guestSummary->currently_in ?? 0),
                'total_institutions' => (int) ($guestSummary->total_institutions ?? 0),
                'magang_today' => (int) ($guestSummary->magang_today ?? 0),
                'magang_currently_in' => (int) ($guestSummary->magang_currently_in ?? 0),
                'total_magang_month' => (int) ($guestSummary->total_magang_month ?? 0),
                'total_tamu_month' => (int) ($guestSummary->total_tamu_month ?? 0),
                'vendor_today' => (int) ($guestSummary->vendor_today ?? 0),
                'vendor_this_week' => (int) ($guestSummary->vendor_this_week ?? 0),
                'vendor_this_month' => (int) ($guestSummary->vendor_this_month ?? 0),
                'vendor_currently_in' => (int) ($guestSummary->vendor_currently_in ?? 0),
                'vendor_total' => (int) ($guestSummary->vendor_total ?? 0),
                'by_status' => $guestStatusCounts,
                'by_category' => [
                    'tamu' => (int) ($guestSummary->total_tamu_month ?? 0),
                    'magang' => (int) ($guestSummary->total_magang_month ?? 0),
                    'vendor' => (int) ($guestSummary->vendor_this_month ?? 0),
                ],
                'by_category_periods' => [
                    'today' => [
                        'tamu' => (int) ($guestSummary->tamu_today ?? 0),
                        'magang' => (int) ($guestSummary->magang_today ?? 0),
                        'vendor' => (int) ($guestSummary->vendor_today ?? 0),
                    ],
                    'week' => [
                        'tamu' => (int) ($guestSummary->tamu_week ?? 0),
                        'magang' => (int) ($guestSummary->magang_week ?? 0),
                        'vendor' => (int) ($guestSummary->vendor_this_week ?? 0),
                    ],
                    'month' => [
                        'tamu' => (int) ($guestSummary->total_tamu_month ?? 0),
                        'magang' => (int) ($guestSummary->total_magang_month ?? 0),
                        'vendor' => (int) ($guestSummary->vendor_this_month ?? 0),
                    ],
                    'all' => [
                        'tamu' => (int) ($guestSummary->tamu_all ?? 0),
                        'magang' => (int) ($guestSummary->magang_all ?? 0),
                        'vendor' => (int) ($guestSummary->vendor_total ?? 0),
                    ],
                ],
                'by_floor' => $visitsByFloor,
                'by_division' => $mappedByDivision,
                'floor_monitoring' => $floorMonitoring,
                'key_floors' => $keyFloors,
                'division_monitoring' => $divisionMonitoring,
                'key_divisions' => $keyDivisions,
                'trend' => $sevenDaysTrend,
                'weekly_trend' => $weeklyTrend,
                'monthly_trend' => $monthlyTrend,
                'available_months' => $availableMonths,
                'period_summary' => $activeSummary,
                'period_summaries' => $periodSummaries,
            ],
            'security_stats' => [
                'checks_today' => (int) ($secSummary->checks_today ?? 0) + (int) $checklistChecksToday,
                'checks_in_period' => $periodChecksCount,
                'total_checks_all' => $totalChecksAll,
                'total_areas' => (int) $totalActiveAreasCount,
                'checked_areas_count' => (int) $checkedAreasCount,
                'unchecked_areas_count' => (int) $uncheckedAreasCount,
                'active_sessions_count' => (int) $activeSessionsCount,
                'today_aman' => (int) ($secSummary->today_aman ?? 0),
                'today_perlu_perhatian' => (int) ($secSummary->today_perlu_perhatian ?? 0),
                'today_insiden' => (int) ($secSummary->today_insiden ?? 0),
                'total_aman' => (int) ($secSummary->total_aman ?? 0),
                'total_perlu_perhatian' => (int) ($secSummary->total_perlu_perhatian ?? 0),
                'total_insiden' => (int) ($secSummary->total_insiden ?? 0),
            ],
            'recent_guests' => $recentGuests,
            'recent_security_logs' => $recentSecurityLogs,
        ])->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    public function drilldown(Request $request)
    {
        $type = $request->input('type');
        $today = Carbon::today();
        $startOfWeek = Carbon::now()->startOfWeek();
        $startOfMonth = Carbon::now()->startOfMonth();
        $scheme = ($request->isSecure() || $request->header('x-forwarded-proto') === 'https' || str_contains($request->getHttpHost(), 'vercel.app')) ? 'https' : $request->getScheme();
        $baseUrl = $scheme . '://' . $request->getHttpHost() . '/api';

        $guestColumns = [
            'id', 'name', 'category', 'identity_type', 'institution', 'purpose',
            'work_order_number',
            'destination_division', 'destination_floor', 'card_number', 'submitted_at',
            'status', 'check_in_at', 'check_out_at', 'updated_at',
            DB::raw("CASE WHEN guest_photo IS NOT NULL AND guest_photo != '' THEN 1 ELSE 0 END as has_guest_photo"),
            DB::raw("CASE WHEN identity_photo IS NOT NULL AND identity_photo != '' THEN 1 ELSE 0 END as has_identity_photo"),
        ];

        $securityColumns = [
            'id', 'security_id', 'area_id', 'status', 'description', 'notes', 'checked_at',
            DB::raw("CASE WHEN photo IS NOT NULL AND photo != '' THEN 1 ELSE 0 END as has_photo"),
        ];

        $applyGuestPeriod = function ($q, string $col = 'submitted_at') use ($request, $today, $startOfWeek, $startOfMonth): string {
            $dMonth = trim((string) $request->input('month', ''));
            $dPeriod = trim((string) $request->input('period', 'all'));
            if (preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $dMonth)) {
                $pm = Carbon::createFromFormat('Y-m', $dMonth);
                $q->whereBetween($col, [(clone $pm)->startOfMonth(), (clone $pm)->endOfMonth()]);
                return 'Bulan ' . $pm->translatedFormat('F Y');
            }
            if ($dPeriod === 'today') {
                $q->whereDate($col, $today);
                return 'Hari Ini';
            }
            if ($dPeriod === 'week') {
                $q->where($col, '>=', $startOfWeek);
                return 'Minggu Ini';
            }
            if ($dPeriod === 'month') {
                $q->where($col, '>=', $startOfMonth);
                return 'Bulan Ini (' . Carbon::now()->translatedFormat('F Y') . ')';
            }
            return 'Semua Waktu';
        };

        switch ($type) {
            case 'today_guests':
                $items = Guest::select($guestColumns)
                    ->whereDate('submitted_at', $today)
                    ->latest('submitted_at')
                    ->get();
                $title = 'Tamu Hari Ini';
                $subtitle = 'Registrasi kunjungan seluruh tamu dan magang hari ini (' . $today->translatedFormat('d F Y') . ')';
                $category = 'guest';
                $linkTo = '/guests?date=' . $today->format('Y-m-d');
                break;

            case 'magang':
                $items = Guest::select($guestColumns)
                    ->where('category', 'magang')
                    ->where('submitted_at', '>=', $startOfMonth)
                    ->latest('submitted_at')
                    ->get();
                $title = 'Anak Magang / PKL Bulan Ini';
                $subtitle = 'Daftar seluruh peserta magang dan PKL yang aktif pada bulan ini';
                $category = 'guest';
                $linkTo = '/guests?category=magang';
                break;

            case 'month_guests':
                $items = Guest::select($guestColumns)
                    ->where('submitted_at', '>=', $startOfMonth)
                    ->latest('submitted_at')
                    ->get();
                $title = 'Tamu Bulan Ini';
                $subtitle = 'Akumulasi seluruh pengunjung terdaftar pada bulan ' . Carbon::now()->translatedFormat('F Y');
                $category = 'guest';
                $linkTo = '/guests?period=this_month';
                break;

            case 'period_guests':
            case 'guest_filter':
                $q = Guest::select($guestColumns);
                $pLabel = $applyGuestPeriod($q);
                $filterStatus = trim((string) $request->input('status', ''));
                $filterCategory = trim((string) $request->input('category', ''));
                if ($filterStatus !== '') {
                    $q->where('status', $filterStatus);
                }
                if ($filterCategory === 'tamu') {
                    $q->where(function ($sub) {
                        $sub->where('category', 'tamu')->orWhereNull('category');
                    });
                } elseif ($filterCategory === 'magang' || $filterCategory === 'vendor') {
                    $q->where('category', $filterCategory);
                }
                $items = $q->latest('submitted_at')->get();
                $catNames = ['tamu' => 'Tamu Umum', 'magang' => 'Tamu Magang / PKL', 'vendor' => 'Tamu Vendor'];
                $titleParts = array_filter([
                    $catNames[$filterCategory] ?? null,
                    $filterStatus !== '' ? "Status {$filterStatus}" : null,
                ]);
                $title = !empty($titleParts) ? implode(' • ', $titleParts) : "Data Kunjungan ({$pLabel})";
                $subtitle = "Periode: {$pLabel} — total " . count($items) . " data pengunjung.";
                $category = 'guest';
                $linkTo = '/guests';
                break;

            case 'waiting_guests':
                $items = Guest::select($guestColumns)
                    ->where('status', 'Menunggu Verifikasi')
                    ->latest('submitted_at')
                    ->get();
                $title = 'Antrean Tamu Menunggu Verifikasi';
                $subtitle = 'Seluruh tamu yang menunggu verifikasi identitas & pengambilan kartu oleh Security Lt. 11';
                $category = 'guest';
                $linkTo = '/guests?status=' . urlencode('Menunggu Verifikasi');
                break;

            case 'currently_in':
                $items = Guest::select($guestColumns)
                    ->where('status', 'Sedang Berkunjung')
                    ->latest('check_in_at')
                    ->get();
                $title = 'Pengunjung Sedang di Gedung';
                $subtitle = 'Daftar tamu dan anak magang yang sedang aktif berada di area gedung saat ini';
                $category = 'guest';
                $linkTo = '/guests?status=Sedang Berkunjung';
                break;

            case 'vendor_active':
                $items = Guest::select($guestColumns)
                    ->where('category', 'vendor')
                    ->where('status', 'Sedang Berkunjung')
                    ->latest('check_in_at')
                    ->get();
                $title = 'Tamu Vendor Sedang Masuk / Aktif di Gedung';
                $subtitle = 'Daftar teknisi / petugas vendor yang sedang aktif bekerja di area gedung saat ini';
                $category = 'guest';
                $linkTo = '/guests?category=vendor&status=' . urlencode('Sedang Berkunjung');
                break;

            case 'vendor_today':
                $items = Guest::select($guestColumns)
                    ->where('category', 'vendor')
                    ->whereDate('submitted_at', $today)
                    ->latest('submitted_at')
                    ->get();
                $title = 'Tamu Vendor Hari Ini';
                $subtitle = 'Daftar seluruh kunjungan vendor hari ini (' . $today->translatedFormat('d F Y') . ')';
                $category = 'guest';
                $linkTo = '/guests?category=vendor&date=' . $today->format('Y-m-d');
                break;

            case 'vendor_week':
                $items = Guest::select($guestColumns)
                    ->where('category', 'vendor')
                    ->where('submitted_at', '>=', $startOfWeek)
                    ->latest('submitted_at')
                    ->get();
                $title = 'Tamu Vendor Minggu Ini';
                $subtitle = 'Akumulasi kunjungan vendor pada minggu berjalan (mulai ' . $startOfWeek->translatedFormat('d F Y') . ')';
                $category = 'guest';
                $linkTo = '/guests?category=vendor&period=this_week';
                break;

            case 'vendor_month':
                $items = Guest::select($guestColumns)
                    ->where('category', 'vendor')
                    ->where('submitted_at', '>=', $startOfMonth)
                    ->latest('submitted_at')
                    ->get();
                $title = 'Tamu Vendor Bulan Ini';
                $subtitle = 'Akumulasi seluruh kunjungan vendor pada bulan ' . Carbon::now()->translatedFormat('F Y');
                $category = 'guest';
                $linkTo = '/guests?category=vendor&period=this_month';
                break;

            case 'vendor_all':
                $items = Guest::select($guestColumns)
                    ->where('category', 'vendor')
                    ->latest('submitted_at')
                    ->get();
                $title = 'Semua Riwayat Tamu Vendor & Kontraktor';
                $subtitle = 'Daftar keseluruhan kunjungan teknisi dan mitra vendor yang tercatat';
                $category = 'guest';
                $linkTo = '/guests?category=vendor';
                break;

            case 'institutions':
                $items = Guest::select(
                    'institution',
                    DB::raw('count(*) as total_visits'),
                    DB::raw("sum(case when category = 'magang' then 1 else 0 end) as magang_visits"),
                    DB::raw("sum(case when status = 'Sedang Berkunjung' then 1 else 0 end) as currently_in"),
                    DB::raw('max(submitted_at) as last_visit')
                )
                    ->groupBy('institution')
                    ->orderByDesc('total_visits')
                    ->get();
                $title = 'Instansi Terdaftar';
                $subtitle = 'Rincian seluruh mitra, instansi korporasi, dan universitas yang tercatat';
                $category = 'institution';
                $linkTo = '/guests';
                break;

            case 'checks_today':
                $legacyItems = SecurityLog::with(['security:id,name', 'area:id,name,floor,building_id', 'area.building:id,name'])
                    ->select($securityColumns)
                    ->whereDate('checked_at', $today)
                    ->latest('checked_at')
                    ->get();

                $checklistItems = collect();
                if (\Illuminate\Support\Facades\Schema::hasTable('security_check_items')) {
                    $rows = DB::table('security_check_items as ci')
                        ->join('security_check_sessions as cs', 'cs.id', '=', 'ci.session_id')
                        ->where('ci.is_checked', 1)
                        ->whereDate('ci.checked_at', $today)
                        ->select([
                            'ci.id',
                            'ci.location_name',
                            'ci.description',
                            'ci.checked_at',
                            'cs.floor',
                            'cs.officer_name',
                        ])
                        ->orderByDesc('ci.checked_at')
                        ->get();

                    $checklistItems = $rows->map(function ($r) {
                        return [
                            'id' => 'chk-' . $r->id,
                            'area' => ['name' => $r->location_name, 'floor' => $r->floor],
                            'security' => ['name' => $r->officer_name ?: 'Security Officer'],
                            'status' => 'Sudah Diperiksa',
                            'description' => $r->description ?: 'Pemeriksaan harian Security Book selesai.',
                            'notes' => null,
                            'checked_at' => $r->checked_at,
                            'has_photo' => 0,
                            'photo_url' => null,
                        ];
                    });
                }

                $legacyFormatted = $legacyItems->map(function ($l) use ($baseUrl) {
                    $l->photo_url = $l->has_photo ? "$baseUrl/security-logs/{$l->id}/photo" : null;
                    return $l;
                });

                $items = $checklistItems->concat($legacyFormatted)->values();
                $title = 'Pengecekan Patroli Hari Ini';
                $subtitle = 'Seluruh titik pemeriksaan patroli security pada hari ini (' . $today->translatedFormat('d F Y') . ')';
                $category = 'security';
                $linkTo = '/security-book';
                break;

            case 'checked_areas':
            case 'unchecked_areas':
                $legacyCheckedIds = SecurityLog::whereDate('checked_at', $today)->pluck('area_id')->toArray();
                $allActiveAreas = Area::where('active', true)->orderBy('floor')->orderBy('name')->get();
                $activeByFloorName = [];
                $activeByName = [];
                $activeIdSet = [];
                foreach ($allActiveAreas as $aa) {
                    $activeIdSet[(int) $aa->id] = true;
                    $flKey = strtolower(trim((string) ($aa->floor ?? '')));
                    $nmKey = strtolower(trim((string) ($aa->name ?? '')));
                    if ($nmKey !== '') {
                        $activeByFloorName["{$flKey}|{$nmKey}"] = (int) $aa->id;
                        if (!isset($activeByName[$nmKey])) {
                            $activeByName[$nmKey] = (int) $aa->id;
                        }
                    }
                }

                $checklistCheckedRows = \Illuminate\Support\Facades\Schema::hasTable('security_check_items')
                    ? DB::table('security_check_items as ci')
                        ->join('security_check_sessions as cs', 'cs.id', '=', 'ci.session_id')
                        ->where('ci.is_checked', 1)
                        ->whereDate('ci.checked_at', $today)
                        ->select(['ci.area_id', 'ci.location_name', 'ci.description', 'ci.checked_at', 'cs.floor as session_floor', 'cs.officer_name'])
                        ->orderByDesc('ci.checked_at')
                        ->get()
                    : collect();

                $checklistAreaMap = [];
                $resolvedChecklistIds = [];
                foreach ($checklistCheckedRows as $cr) {
                    $aid = (!empty($cr->area_id) && isset($activeIdSet[(int) $cr->area_id]))
                        ? (int) $cr->area_id
                        : ($activeByFloorName[strtolower(trim((string) ($cr->session_floor ?? ''))) . '|' . strtolower(trim((string) ($cr->location_name ?? '')))]
                            ?? ($activeByName[strtolower(trim((string) ($cr->location_name ?? '')))] ?? null));
                    if ($aid !== null) {
                        $resolvedChecklistIds[] = $aid;
                        if (!isset($checklistAreaMap[$aid])) {
                            $checklistAreaMap[$aid] = $cr;
                        }
                    }
                }
                $checkedAreaIds = array_values(array_unique(array_merge(
                    array_values(array_filter($legacyCheckedIds, fn ($id) => isset($activeIdSet[(int) $id]))),
                    $resolvedChecklistIds
                )));

                if ($type === 'checked_areas') {
                    $items = $allActiveAreas
                        ->whereIn('id', $checkedAreaIds)
                        ->values()
                        ->map(function ($area) use ($today, $baseUrl, $checklistAreaMap) {
                            $latestLog = SecurityLog::with('security:id,name')
                                ->select([
                                    'id', 'security_id', 'area_id', 'status', 'description', 'notes', 'checked_at',
                                    DB::raw("CASE WHEN photo IS NOT NULL AND photo != '' THEN 1 ELSE 0 END as has_photo")
                                ])
                                ->where('area_id', $area->id)
                                ->whereDate('checked_at', $today)
                                ->latest('checked_at')
                                ->first();
                            $chk = $checklistAreaMap[$area->id] ?? null;

                            return [
                                'id' => $area->id,
                                'name' => $area->name,
                                'floor' => $area->floor,
                                'description' => $chk?->description ?? $area->description,
                                'latest_status' => $latestLog?->status ?? 'Sudah Diperiksa',
                                'checked_at' => $chk?->checked_at ?? $latestLog?->checked_at,
                                'security_name' => $chk?->officer_name ?? $latestLog?->security?->name ?? '-',
                                'notes' => $chk?->description ?? $latestLog?->notes ?? $latestLog?->description,
                                'photo_url' => $latestLog?->has_photo ? "$baseUrl/security-logs/{$latestLog->id}/photo" : null,
                            ];
                        });
                    $title = 'Area Sudah Diperiksa Hari Ini';
                    $subtitle = 'Daftar titik lokasi yang telah diinspeksi oleh petugas security hari ini';
                    $category = 'area_checked';
                    $linkTo = '/security-book';
                } else {
                    $items = $allActiveAreas
                        ->whereNotIn('id', $checkedAreaIds)
                        ->values()
                        ->map(function ($area) {
                            return [
                                'id' => $area->id,
                                'name' => $area->name,
                                'floor' => $area->floor,
                                'description' => $area->description,
                                'status' => 'Perlu Patroli Shift Ini',
                            ];
                        });
                    $title = 'Area Belum Diperiksa Hari Ini';
                    $subtitle = 'Daftar lokasi gedung yang belum mendapatkan patroli pada hari ini';
                    $category = 'area_unchecked';
                    $linkTo = '/security-book';
                }
                break;

            case 'active_sessions':
                $items = \Illuminate\Support\Facades\Schema::hasTable('security_check_sessions')
                    ? DB::table('security_check_sessions')
                        ->where('status', 'Sedang Berjalan')
                        ->orderByDesc('started_at')
                        ->get()
                    : collect();
                $title = 'Sesi Patroli Sedang Berjalan';
                $subtitle = 'Daftar sesi pemeriksaan Security Book yang masih aktif dan belum diselesaikan';
                $category = 'sessions';
                $linkTo = '/security-book';
                break;

            case 'all_aman':
                $items = SecurityLog::with(['security:id,name', 'area:id,name,floor,building_id', 'area.building:id,name'])
                    ->select($securityColumns)
                    ->where('status', 'Aman')
                    ->latest('checked_at')
                    ->take(50)
                    ->get();
                $title = 'Inspeksi Status Aman (All-Time)';
                $subtitle = 'Daftar inspeksi keamanan yang diverifikasi dalam kondisi aman dan kondusif';
                $category = 'security';
                $linkTo = '/security-book?status=Aman';
                break;

            case 'perlu_perhatian':
                $items = SecurityLog::with(['security:id,name', 'area:id,name,floor,building_id', 'area.building:id,name'])
                    ->select($securityColumns)
                    ->where('status', 'Perlu Perhatian')
                    ->latest('checked_at')
                    ->get();
                $title = 'Inspeksi Perlu Perhatian';
                $subtitle = 'Temuan patroli yang memerlukan atensi atau perbaikan fasilitas';
                $category = 'security';
                $linkTo = '/security-book?status=Perlu Perhatian';
                break;

            case 'insiden':
                $items = SecurityLog::with(['security:id,name', 'area:id,name,floor,building_id', 'area.building:id,name'])
                    ->select($securityColumns)
                    ->where('status', 'Insiden')
                    ->latest('checked_at')
                    ->get();
                $title = 'Insiden Keamanan Gedung';
                $subtitle = 'Laporan insiden abnormal yang membutuhkan penanganan darurat/khusus';
                $category = 'security';
                $linkTo = '/security-book?status=Insiden';
                break;

            case 'floor_11':
                $items = Guest::select($guestColumns)
                    ->where('destination_floor', 'LIKE', '%11%')
                    ->latest('submitted_at')
                    ->get();
                $title = 'Monitoring Tamu Lantai 11';
                $subtitle = 'Rincian seluruh tamu yang berkunjung ke Lantai 11 (Security Meja Resepsionis & Operasional)';
                $category = 'guest';
                $linkTo = '/guests?floor=Lantai 11';
                break;

            case 'floor_15':
                $items = Guest::select($guestColumns)
                    ->where('destination_floor', 'LIKE', '%15%')
                    ->latest('submitted_at')
                    ->get();
                $title = 'Monitoring Tamu Lantai 15';
                $subtitle = 'Rincian tamu eksekutif, mitra VVIP, dan agenda rapat di Lantai 15 (Executive Boardroom & Direksi)';
                $category = 'guest';
                $linkTo = '/guests?floor=Lantai 15';
                break;

            case 'floor_16':
                $items = Guest::select($guestColumns)
                    ->where('destination_floor', 'LIKE', '%16%')
                    ->latest('submitted_at')
                    ->get();
                $title = 'Monitoring Tamu Lantai 16 (Rooftop)';
                $subtitle = 'Rincian teknisi vendor genset, chiller, fasilitas teknik di Lantai 16 (Rooftop & Helipad)';
                $category = 'guest';
                $linkTo = '/guests?floor=Lantai 16 (Rooftop)';
                break;

            case 'floor':
                $targetFloor = $request->input('floor', 'Lantai 11');
                $q = Guest::select($guestColumns);
                $pLabel = $applyGuestPeriod($q);
                if ($targetFloor === 'Belum Ditentukan' || $targetFloor === 'Menunggu Lt.' || $targetFloor === 'Lantai Penempatan') {
                    $q->where(function ($sub) {
                        $sub->whereNull('destination_floor')
                            ->orWhere('destination_floor', '')
                            ->orWhere('destination_floor', '-')
                            ->orWhere('destination_floor', 'Belum Ditentukan')
                            ->orWhere('destination_floor', 'Lantai Penempatan');
                    });
                } else {
                    $q->where(function ($sub) use ($targetFloor) {
                        $sub->where('destination_floor', $targetFloor)
                            ->orWhere('destination_floor', 'LIKE', "%{$targetFloor}%");
                    });
                }
                $items = $q->latest('submitted_at')->get();
                $title = "Monitoring Tamu: {$targetFloor}";
                $subtitle = "Rincian pengunjung ke {$targetFloor} ({$pLabel}) — total " . count($items) . " data.";
                $category = 'guest';
                $linkTo = ($targetFloor === 'Belum Ditentukan' || $targetFloor === 'Menunggu Lt.')
                    ? '/guests?status=' . urlencode('Menunggu Verifikasi')
                    : '/guests?floor=' . urlencode($targetFloor);
                break;

            case 'direksi':
                $items = Guest::select($guestColumns)
                    ->where(function ($q) {
                        $q->where('destination_division', 'LIKE', '%Direkt%')
                          ->orWhere('destination_division', 'LIKE', '%Direksi%')
                          ->orWhere('meeting_with', 'LIKE', '%Direkt%');
                    })
                    ->latest('submitted_at')
                    ->get();
                $title = 'Monitoring Kunjungan Jajaran Direksi';
                $subtitle = 'Rincian seluruh tamu audiensi pimpinan dan rapat bersama Jajaran Direktur (5 Direksi)';
                $category = 'guest';
                $linkTo = '/guests?search=Direktur';
                break;

            case 'division':
                $targetDiv = $request->input('division', 'Divisi Pengadaan dan Umum');
                $q = Guest::select($guestColumns);
                $pLabel = $applyGuestPeriod($q);
                $q->where(function ($sub) use ($targetDiv) {
                    $sub->where('destination_division', $targetDiv)
                        ->orWhere('destination_division', 'LIKE', "%{$targetDiv}%");

                    // Keyword match for legacy data
                    if (str_contains($targetDiv, 'Transformasi Digital')) {
                        $sub->orWhere('destination_division', 'LIKE', '%IT%');
                    } elseif (str_contains($targetDiv, 'Keuangan')) {
                        $sub->orWhere('destination_division', 'LIKE', '%Keuangan%');
                    } elseif (str_contains($targetDiv, 'Hukum')) {
                        $sub->orWhere('destination_division', 'LIKE', '%Legal%');
                    } elseif (str_contains($targetDiv, 'Operasional SDM')) {
                        $sub->orWhere('destination_division', 'Operasional')
                            ->orWhere('destination_division', 'LIKE', '%Human Capital%');
                    } elseif (str_contains($targetDiv, 'Direktur')) {
                        $short = str_replace('Direktur ', '', $targetDiv);
                        $sub->orWhere('meeting_with', 'LIKE', "%{$short}%")
                            ->orWhere('destination_division', 'LIKE', "%{$short}%");
                    }
                });
                $items = $q->latest('submitted_at')->get();
                $title = "Monitoring Tamu: {$targetDiv}";
                $subtitle = "Rincian tamu ke {$targetDiv} ({$pLabel}) — total " . count($items) . " data.";
                $category = 'guest';
                $linkTo = '/guests?search=' . urlencode($targetDiv);
                break;

            default:
                return response()->json(['message' => 'Tipe drilldown tidak dikenali.'], 400);
        }

        if ($category === 'guest') {
            $items->transform(function ($g) use ($baseUrl) {
                $g->guest_photo_url = $g->has_guest_photo ? "$baseUrl/guests/{$g->id}/photo" : null;
                $g->identity_photo_url = $g->has_identity_photo ? "$baseUrl/guests/{$g->id}/identity-photo" : null;
                return $g;
            });
        } elseif ($category === 'security' && $type !== 'checks_today') {
            $items->transform(function ($l) use ($baseUrl) {
                $l->photo_url = $l->has_photo ? "$baseUrl/security-logs/{$l->id}/photo" : null;
                return $l;
            });
        }

        return response()->json([
            'type' => $type,
            'title' => $title,
            'subtitle' => $subtitle,
            'category' => $category,
            'link_to' => $linkTo,
            'linkTo' => $linkTo,
            'total' => count($items),
            'items' => $items,
        ]);
    }
}
