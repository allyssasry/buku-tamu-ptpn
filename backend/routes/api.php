<?php

use App\Http\Controllers\AiAnalysisController;
use App\Http\Controllers\AreaController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BuildingController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\FloorController;
use App\Http\Controllers\GuestController;
use App\Http\Controllers\IdentityDepositController;
use App\Http\Controllers\MeetingRoomController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\SecurityChecklistController;
use App\Http\Controllers\SecurityLogController;
use App\Http\Controllers\UserController;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Public Endpoints
Route::post('/login', [AuthController::class, 'login']);
Route::post('/guests', [GuestController::class, 'store']); // Public guest registration form
Route::get('/areas', [AreaController::class, 'index']); // Public so guest form can load available floors
Route::get('/floors', [FloorController::class, 'index']); // Public list of building floors
Route::get('/buildings', [BuildingController::class, 'index']); // Public list of buildings
Route::get('/active-cards', [GuestController::class, 'activeCards']); // Public list of currently occupied access cards
Route::get('/guests/{id}/photo', [GuestController::class, 'photo']);
Route::get('/guests/{id}/identity-photo', [GuestController::class, 'identityPhoto']);
Route::get('/guests/{id}/work-order-document', [GuestController::class, 'workOrderDocument']);
Route::get('/security-logs/{id}/photo', [SecurityLogController::class, 'photo']);
Route::get('/security-checklists/photos/{photoId}', [SecurityChecklistController::class, 'photo']);
Route::post('/webhooks/one-ga/meeting-rooms', [MeetingRoomController::class, 'webhook']); // Inbound webhook from ONE GA

// Protected Endpoints via Sanctum
Route::middleware('auth:sanctum')->group(function () {
    // Auth
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    // Guests Management & Verification
    Route::get('/guests', [GuestController::class, 'index']);
    Route::post('/guests/bulk-delete', [GuestController::class, 'bulkDestroy']);
    Route::get('/guests/{id}', [GuestController::class, 'show']);
    Route::put('/guests/{id}', [GuestController::class, 'update']);
    Route::delete('/guests/{id}', [GuestController::class, 'destroy']);
    Route::post('/guests/{id}/verify', [GuestController::class, 'verify']);
    Route::post('/guests/{id}/checkin', [GuestController::class, 'checkin']);
    Route::post('/guests/{id}/checkout', [GuestController::class, 'checkout']);

    // Identity Deposit
    Route::get('/identity-deposits', [IdentityDepositController::class, 'index']);
    Route::post('/identity-deposits', [IdentityDepositController::class, 'store']);
    Route::post('/identity-deposits/{id}/return', [IdentityDepositController::class, 'returnDeposit']);

    // Security Book (Area Monitoring & Daily Checklist)
    Route::get('/security-logs', [SecurityLogController::class, 'index']);
    Route::post('/security-logs', [SecurityLogController::class, 'store']);
    Route::get('/security-logs/{id}', [SecurityLogController::class, 'show']);

    Route::get('/security-checklists/template', [SecurityChecklistController::class, 'template']);
    Route::get('/security-checklists', [SecurityChecklistController::class, 'index']);
    Route::post('/security-checklists', [SecurityChecklistController::class, 'store']);
    Route::post('/security-checklists/bulk-delete', [SecurityChecklistController::class, 'bulkDestroy']);
    Route::get('/security-checklists/{id}', [SecurityChecklistController::class, 'show']);
    Route::delete('/security-checklists/{id}', [SecurityChecklistController::class, 'destroy']);
    Route::post('/security-checklists/{id}/complete', [SecurityChecklistController::class, 'complete']);
    Route::put('/security-checklists/items/{itemId}', [SecurityChecklistController::class, 'updateItem']);
    Route::post('/security-checklists/items/{itemId}/photos', [SecurityChecklistController::class, 'addPhoto']);
    Route::delete('/security-checklists/photos/{photoId}', [SecurityChecklistController::class, 'deletePhoto']);

    // Areas
    Route::post('/areas', [AreaController::class, 'store']);
    Route::post('/areas/bulk-delete', [AreaController::class, 'bulkDestroy']);
    Route::post('/areas/bulk-deactivate', [AreaController::class, 'bulkDeactivate']);
    Route::put('/areas/{id}', [AreaController::class, 'update']);
    Route::delete('/areas/{id}', [AreaController::class, 'destroy']);

    // Buildings (Master Data Gedung)
    Route::post('/buildings', [BuildingController::class, 'store']);
    Route::get('/buildings/{id}', [BuildingController::class, 'show']);
    Route::put('/buildings/{id}', [BuildingController::class, 'update']);
    Route::delete('/buildings/{id}', [BuildingController::class, 'destroy']);

    // Floors (Master Data Lantai Gedung)
    Route::post('/floors', [FloorController::class, 'store']);
    Route::post('/floors/bulk-delete', [FloorController::class, 'bulkDestroy']);
    Route::post('/floors/bulk-deactivate', [FloorController::class, 'bulkDeactivate']);
    Route::put('/floors/{id}', [FloorController::class, 'update']);
    Route::delete('/floors/{id}', [FloorController::class, 'destroy']);

    // Users Management
    Route::get('/users', [UserController::class, 'index']);
    Route::post('/users', [UserController::class, 'store']);
    Route::put('/users/{id}', [UserController::class, 'update']);
    Route::delete('/users/{id}', [UserController::class, 'destroy']);

    // Dashboard
    Route::get('/dashboard', [DashboardController::class, 'index']);
    Route::get('/dashboard/drilldown', [DashboardController::class, 'drilldown']);

    // Meeting Rooms (Read-only schedule synced from ONE GA)
    Route::get('/meeting-rooms/schedule', [MeetingRoomController::class, 'schedule']);
    Route::post('/meeting-rooms/simulate-webhook', [MeetingRoomController::class, 'simulateWebhook']);
    Route::delete('/meeting-rooms/demo-data', [MeetingRoomController::class, 'clearDemoData']);

    // Reports
    Route::get('/reports/guests', [ReportController::class, 'guests']);
    Route::get('/reports/security', [ReportController::class, 'security']);

    // AI Analysis
    Route::post('/ai/analyze', [AiAnalysisController::class, 'analyze']);

    // Audit Logs
    Route::get('/audit-logs', function (Request $request) {
        $logs = AuditLog::with('user')->latest('created_at')->paginate($request->input('per_page', 25));
        return response()->json($logs);
    });
});
