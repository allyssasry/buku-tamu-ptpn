<?php

namespace App\Http\Controllers;

use App\Models\Area;
use App\Models\Guest;
use App\Models\SecurityLog;
use App\Models\SecurityOfficer;
use App\Models\User;
use App\Services\FileStorageService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReportController extends Controller
{
    public function guests(Request $request)
    {
        $query = Guest::with(['verifiedBy:id,name', 'checkedOutBy:id,name']);

        // Date Period Filtering
        $period = $request->input('period', 'today');
        if ($request->filled('date') || $period === 'date') {
            $targetDate = $request->filled('date')
                ? Carbon::parse($request->input('date'))->toDateString()
                : Carbon::today()->toDateString();
            $query->whereDate('submitted_at', $targetDate);
        } elseif ($period === 'today') {
            $query->whereDate('submitted_at', Carbon::today());
        } elseif ($period === 'this_week') {
            $query->where('submitted_at', '>=', Carbon::now()->startOfWeek());
        } elseif ($period === 'this_month') {
            $query->where('submitted_at', '>=', Carbon::now()->startOfMonth());
        } elseif ($period === 'custom') {
            if ($request->filled('start_date') && $request->filled('end_date')) {
                $query->whereBetween('submitted_at', [
                    Carbon::parse($request->start_date)->startOfDay(),
                    Carbon::parse($request->end_date)->endOfDay(),
                ]);
            }
        }

        if ($request->filled('institution') && $request->institution !== 'all') {
            $query->where('institution', $request->institution);
        }

        if ($request->filled('division') && $request->division !== 'all') {
            $query->where('destination_division', $request->division);
        }

        if ($request->filled('floor') && $request->floor !== 'all') {
            $query->where('destination_floor', $request->floor);
        }

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        if ($request->filled('category') && $request->category !== 'all') {
            $query->where('category', $request->category);
        }

        // Only select required report columns, excluding massive base64 identity_photo and guest_photo to stay within Vercel's payload limits
        $allMatchingGuests = (clone $query)
            ->select([
                'id', 'name', 'institution', 'position', 'phone', 'email', 'address', 'notes',
                'category', 'card_number', 'purpose', 'work_order_number', 'items_brought_in', 'items_brought_out',
                'meeting_with', 'destination_division',
                'destination_floor', 'identity_type', 'identity_number', 'status', 'consent',
                'submitted_at', 'verified_at', 'check_in_at', 'check_out_at',
                'created_by', 'verified_by', 'checked_out_by'
            ])
            ->orderByDesc('submitted_at')
            ->get();

        // 1. Aggregations
        $totalVisits = $allMatchingGuests->count();
        $currentlyInCount = $allMatchingGuests->where('status', 'Sedang Berkunjung')->count();

        // By Institution
        $byInstitution = $allMatchingGuests->groupBy('institution')->map(function ($group, $inst) {
            return ['institution' => $inst, 'count' => $group->count()];
        })->sortByDesc('count')->values();

        // By Division
        $byDivision = $allMatchingGuests->groupBy('destination_division')->map(function ($group, $div) {
            return ['division' => $div, 'count' => $group->count()];
        })->sortByDesc('count')->values();

        // By Floor
        $byFloor = $allMatchingGuests->groupBy('destination_floor')->map(function ($group, $floor) {
            return ['floor' => $floor, 'count' => $group->count()];
        })->sortByDesc('count')->values();

        // By Day
        $byDay = $allMatchingGuests->groupBy(function ($g) {
            return Carbon::parse($g->submitted_at)->format('Y-m-d');
        })->map(function ($group, $date) {
            return ['date' => $date, 'count' => $group->count()];
        })->sortBy('date')->values();

        // Peak Hours (08:00 - 17:00 distribution)
        $hourlyMap = [];
        for ($h = 7; $h <= 18; $h++) {
            $label = sprintf('%02d:00 - %02d:00', $h, $h + 1);
            $hourlyMap[$label] = 0;
        }

        foreach ($allMatchingGuests as $g) {
            $hour = Carbon::parse($g->submitted_at)->hour;
            if ($hour >= 7 && $hour <= 18) {
                $label = sprintf('%02d:00 - %02d:00', $hour, $hour + 1);
                $hourlyMap[$label] = ($hourlyMap[$label] ?? 0) + 1;
            }
        }

        $peakHours = [];
        foreach ($hourlyMap as $hourSlot => $cnt) {
            $peakHours[] = ['hour' => $hourSlot, 'count' => $cnt];
        }

        return response()->json([
            'summary' => [
                'total_visits' => $totalVisits,
                'total_tamu' => $allMatchingGuests->filter(fn ($g) => ($g->category ?? 'tamu') === 'tamu')->count(),
                'total_magang' => $allMatchingGuests->where('category', 'magang')->count(),
                'total_vendor' => $allMatchingGuests->where('category', 'vendor')->count(),
                'currently_in' => $currentlyInCount,
                'unique_institutions' => $byInstitution->count(),
            ],
            'by_institution' => $byInstitution,
            'by_division' => $byDivision,
            'by_floor' => $byFloor,
            'by_day' => $byDay,
            'peak_hours' => $peakHours,
            'data' => $allMatchingGuests,
        ]);
    }

    public function security(Request $request)
    {
        $query = SecurityLog::with(['security', 'area.building']);

        $period = $request->input('period', 'today');
        $rangeStart = null;
        $rangeEnd = null;
        $singleTargetDate = null;

        if ($request->filled('date') || $period === 'date') {
            $singleTargetDate = $request->filled('date')
                ? Carbon::parse($request->input('date'))->toDateString()
                : Carbon::today()->toDateString();
            $rangeStart = Carbon::parse($singleTargetDate)->startOfDay();
            $rangeEnd = Carbon::parse($singleTargetDate)->endOfDay();
            $query->whereDate('checked_at', $singleTargetDate);
        } elseif ($period === 'today') {
            $singleTargetDate = Carbon::today()->toDateString();
            $rangeStart = Carbon::today();
            $rangeEnd = Carbon::now()->endOfDay();
            $query->whereDate('checked_at', $singleTargetDate);
        } elseif ($period === 'this_week') {
            $rangeStart = Carbon::now()->startOfWeek();
            $rangeEnd = Carbon::now()->endOfDay();
            $query->where('checked_at', '>=', $rangeStart);
        } elseif ($period === 'this_month') {
            $rangeStart = Carbon::now()->startOfMonth();
            $rangeEnd = Carbon::now()->endOfDay();
            $query->where('checked_at', '>=', $rangeStart);
        } elseif ($period === 'custom') {
            if ($request->filled('start_date') && $request->filled('end_date')) {
                $rangeStart = Carbon::parse($request->start_date)->startOfDay();
                $rangeEnd = Carbon::parse($request->end_date)->endOfDay();
                $query->whereBetween('checked_at', [$rangeStart, $rangeEnd]);
            }
        }

        $targetOfficer = ($request->filled('officer_name') && $request->officer_name !== 'all')
            ? strtolower(trim((string) $request->officer_name))
            : null;

        if ($request->filled('security_id') && $request->security_id !== 'all') {
            $query->where('security_id', $request->security_id);
        }

        if ($targetOfficer !== null) {
            $query->whereHas('security', function ($sq) use ($targetOfficer) {
                $sq->whereRaw('LOWER(TRIM(name)) = ?', [$targetOfficer]);
            });
        }

        if ($request->filled('area_id') && $request->area_id !== 'all') {
            $query->where('area_id', $request->area_id);
        }

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        $scheme = ($request->isSecure() || $request->header('x-forwarded-proto') === 'https' || str_contains($request->getHttpHost(), 'vercel.app')) ? 'https' : $request->getScheme();
        $baseUrl = $scheme . '://' . $request->getHttpHost() . '/api';

        $legacyLogs = (clone $query)->orderByDesc('checked_at')->get()->map(function ($l) use ($baseUrl) {
            return [
                'id' => $l->id,
                'source' => 'legacy',
                'security_id' => $l->security_id,
                'area_id' => $l->area_id,
                'status' => $l->status,
                'description' => $l->description,
                'notes' => $l->notes,
                'checked_at' => $l->checked_at?->toIso8601String() ?? (string) $l->checked_at,
                'photo_url' => !empty($l->photo) ? "$baseUrl/security-logs/{$l->id}/photo" : null,
                'security' => $l->security ? [
                    'id' => $l->security->id,
                    'name' => $l->security->name,
                ] : null,
                'area' => $l->area ? [
                    'id' => $l->area->id,
                    'name' => $l->area->name,
                    'floor' => $l->area->floor,
                    'building_id' => $l->area->building_id,
                    'building' => $l->area->building ? [
                        'id' => $l->area->building->id,
                        'name' => $l->area->building->name,
                    ] : null,
                ] : null,
            ];
        });

        // Merge Security Book Daily Checklist items (security_check_items)
        $allAreas = Area::with('building')->where('active', true)->get();
        $activeByFloorName = [];
        $activeByName = [];
        $activeById = [];
        foreach ($allAreas as $aa) {
            $activeById[(int) $aa->id] = $aa;
            $flKey = strtolower(trim((string) ($aa->floor ?? '')));
            $nmKey = strtolower(trim((string) ($aa->name ?? '')));
            if ($nmKey !== '') {
                $activeByFloorName["{$flKey}|{$nmKey}"] = $aa->id;
                if (!isset($activeByName[$nmKey])) {
                    $activeByName[$nmKey] = $aa->id;
                }
            }
        }

        $checklistLogs = collect();
        if (\Illuminate\Support\Facades\Schema::hasTable('security_check_items')) {
            $chkQuery = DB::table('security_check_items as ci')
                ->join('security_check_sessions as cs', 'cs.id', '=', 'ci.session_id')
                ->leftJoin('areas as a', 'a.id', '=', 'ci.area_id')
                ->leftJoin('buildings as b', 'b.id', '=', 'cs.building_id')
                ->where('ci.is_checked', 1)
                ->select([
                    'ci.id',
                    'ci.area_id',
                    'ci.location_name',
                    'ci.condition_status',
                    'ci.description',
                    'ci.checked_at',
                    'ci.checked_by_name',
                    'cs.id as session_id',
                    'cs.security_id',
                    'cs.officer_name',
                    'cs.floor as session_floor',
                    'cs.shift as session_shift',
                    'cs.building_id',
                    'cs.building_name',
                    'a.floor as area_floor',
                    'b.name as joined_building_name',
                ]);

            if ($singleTargetDate !== null) {
                $chkQuery->whereDate('ci.checked_at', $singleTargetDate);
            } elseif ($rangeStart && $rangeEnd) {
                $chkQuery->whereBetween('ci.checked_at', [$rangeStart, $rangeEnd]);
            }

            if ($request->filled('security_id') && $request->security_id !== 'all') {
                $chkQuery->where('cs.security_id', $request->security_id);
            }

            if ($targetOfficer !== null) {
                $chkQuery->where(function ($q) use ($targetOfficer) {
                    $q->whereRaw('LOWER(TRIM(COALESCE(ci.checked_by_name, ""))) = ?', [$targetOfficer])
                      ->orWhere(function ($q2) use ($targetOfficer) {
                          $q2->where(function ($empty) {
                              $empty->whereNull('ci.checked_by_name')->orWhere('ci.checked_by_name', '');
                          })->whereRaw('LOWER(TRIM(cs.officer_name)) = ?', [$targetOfficer]);
                      });
                });
            }

            if ($request->filled('area_id') && $request->area_id !== 'all') {
                $chkQuery->where('ci.area_id', $request->area_id);
            }

            if ($request->filled('status') && $request->status !== 'all') {
                $statusVal = $request->status;
                if ($statusVal === 'Aman') {
                    $chkQuery->where(function ($q) {
                        $q->where('ci.condition_status', 'Aman')
                          ->orWhereNull('ci.condition_status')
                          ->orWhere('ci.condition_status', '');
                    });
                } else {
                    $chkQuery->where('ci.condition_status', $statusVal);
                }
            }

            $chkRows = $chkQuery->orderByDesc('ci.checked_at')->get();

            // Fetch first photo per item in 1 batch query
            $itemIds = $chkRows->pluck('id')->all();
            $photoByItemId = [];
            if (!empty($itemIds) && \Illuminate\Support\Facades\Schema::hasTable('security_check_photos')) {
                $photoRows = DB::table('security_check_photos')
                    ->whereIn('check_item_id', $itemIds)
                    ->orderBy('id')
                    ->select(['id', 'check_item_id'])
                    ->get();
                foreach ($photoRows as $pr) {
                    if (!isset($photoByItemId[$pr->check_item_id])) {
                        $photoByItemId[$pr->check_item_id] = $pr->id;
                    }
                }
            }

            $checklistLogs = $chkRows->map(function ($r) use ($baseUrl, $photoByItemId, $activeById, $activeByFloorName, $activeByName) {
                $floorName = $r->session_floor ?: $r->area_floor ?: '-';
                $resolvedAreaId = (!empty($r->area_id) && isset($activeById[(int) $r->area_id]))
                    ? (int) $r->area_id
                    : ($activeByFloorName[strtolower(trim((string) $floorName)) . '|' . strtolower(trim((string) $r->location_name))]
                        ?? ($activeByName[strtolower(trim((string) $r->location_name))] ?? $r->area_id));

                $photoId = $photoByItemId[$r->id] ?? null;
                $condStatus = $r->condition_status ?: 'Aman';
                $buildingLabel = $r->building_name ?: ($r->joined_building_name ?: 'Agro Plaza');
                $officerLabel = $r->checked_by_name ?: ($r->officer_name ?: 'Security Officer');

                return [
                    'id' => 'chk-' . $r->id,
                    'source' => 'checklist',
                    'security_id' => $r->security_id,
                    'area_id' => $resolvedAreaId,
                    'status' => $condStatus,
                    'description' => $r->description ?: "Checklist {$r->location_name} selesai diperiksa ({$condStatus}).",
                    'notes' => "Checklist #{$r->session_id}" . ($r->session_shift ? " • {$r->session_shift}" : ''),
                    'checked_at' => $r->checked_at ? Carbon::parse($r->checked_at)->toIso8601String() : null,
                    'photo_url' => $photoId ? "$baseUrl/security-checklists/photos/{$photoId}" : null,
                    'security' => [
                        'id' => $r->security_id,
                        'name' => $officerLabel,
                    ],
                    'area' => [
                        'id' => $resolvedAreaId,
                        'name' => $r->location_name,
                        'floor' => $floorName,
                        'building_id' => $r->building_id,
                        'building' => [
                            'id' => $r->building_id,
                            'name' => $buildingLabel,
                        ],
                    ],
                ];
            });
        }

        $logs = $checklistLogs
            ->concat($legacyLogs)
            ->sortByDesc('checked_at')
            ->values();

        $totalChecks = $logs->count();
        $amanCount = $logs->where('status', 'Aman')->count();
        $perluPerhatianCount = $logs->where('status', 'Perlu Perhatian')->count();
        $insidenCount = $logs->where('status', 'Insiden')->count();

        $inspectedAreaIds = $logs->pluck('area_id')->filter()->unique()->values()->all();
        $inspectedAreas = $allAreas->filter(fn ($a) => in_array($a->id, $inspectedAreaIds))->values();
        $uninspectedAreas = $allAreas->filter(fn ($a) => !in_array($a->id, $inspectedAreaIds))->values();

        // Gather list of Security Officers for filter dropdown (Master Security + existing records)
        $availableOfficers = [];
        $seenOfficers = [];
        $pushOfficer = function ($rawName) use (&$availableOfficers, &$seenOfficers) {
            $clean = trim((string) $rawName);
            if ($clean === '') return;
            $key = strtolower($clean);
            if (!isset($seenOfficers[$key])) {
                $seenOfficers[$key] = true;
                $availableOfficers[] = $clean;
            }
        };

        try {
            SecurityOfficerController::ensureOfficerSchema();
            foreach (SecurityOfficer::orderBy('name')->pluck('name') as $n) {
                $pushOfficer($n);
            }
        } catch (\Throwable $e) {
            // Skip if officer table unavailable
        }
        try {
            if (Schema::hasTable('security_check_sessions')) {
                foreach (DB::table('security_check_sessions')->whereNotNull('officer_name')->distinct()->pluck('officer_name') as $n) {
                    $pushOfficer($n);
                }
            }
        } catch (\Throwable $e) {
            // Skip
        }
        foreach (User::where('role', 'security')->pluck('name') as $n) {
            $pushOfficer($n);
        }
        sort($availableOfficers, SORT_NATURAL | SORT_FLAG_CASE);

        return response()->json([
            'summary' => [
                'total_checks' => $totalChecks,
                'status_aman' => $amanCount,
                'status_perlu_perhatian' => $perluPerhatianCount,
                'status_insiden' => $insidenCount,
                'inspected_areas_count' => $inspectedAreas->count(),
                'uninspected_areas_count' => $uninspectedAreas->count(),
            ],
            'available_officers' => $availableOfficers,
            'inspected_areas' => $inspectedAreas,
            'uninspected_areas' => $uninspectedAreas,
            'data' => $logs,
        ]);
    }
}
