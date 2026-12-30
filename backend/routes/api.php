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
use App\Http\Controllers\SecurityOfficerController;
use App\Http\Controllers\UserController;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Public Endpoints
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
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
    // Auth (all authenticated users)
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    // Portal Read Endpoints (Admin, Security, Pimpinan)
    Route::middleware('role:admin,security,pimpinan')->group(function () {
        Route::get('/guests', [GuestController::class, 'index']);
        Route::get('/guests/{id}', [GuestController::class, 'show']);

        Route::get('/identity-deposits', [IdentityDepositController::class, 'index']);

        Route::get('/security-logs', [SecurityLogController::class, 'index']);
        Route::get('/security-logs/{id}', [SecurityLogController::class, 'show']);

        Route::get('/security-checklists/template', [SecurityChecklistController::class, 'template']);
        Route::get('/security-checklists', [SecurityChecklistController::class, 'index']);
        Route::get('/security-checklists/{id}', [SecurityChecklistController::class, 'show']);

        Route::get('/security-officers', [SecurityOfficerController::class, 'index']);

        Route::get('/dashboard', [DashboardController::class, 'index']);
        Route::get('/dashboard/drilldown', [DashboardController::class, 'drilldown']);

        Route::get('/meeting-rooms/schedule', [MeetingRoomController::class, 'schedule']);
    });

    // Guests & Security Book Deletion/Edit (Admin & Security)
    Route::middleware('role:admin,security')->group(function () {
        Route::post('/guests/bulk-delete', [GuestController::class, 'bulkDestroy']);
        Route::put('/guests/{id}', [GuestController::class, 'update']);
        Route::delete('/guests/{id}', [GuestController::class, 'destroy']);

        Route::post('/security-checklists/bulk-delete', [SecurityChecklistController::class, 'bulkDestroy']);
        Route::delete('/security-checklists/{id}', [SecurityChecklistController::class, 'destroy']);
    });

    // Operational Actions (Security Only)
    Route::middleware('role:security')->group(function () {
        Route::post('/guests/{id}/verify', [GuestController::class, 'verify']);
        Route::post('/guests/{id}/checkin', [GuestController::class, 'checkin']);
        Route::post('/guests/{id}/checkout', [GuestController::class, 'checkout']);

        Route::post('/identity-deposits', [IdentityDepositController::class, 'store']);
        Route::post('/identity-deposits/{id}/return', [IdentityDepositController::class, 'returnDeposit']);

        Route::post('/security-logs', [SecurityLogController::class, 'store']);

        Route::post('/security-checklists', [SecurityChecklistController::class, 'store']);
        Route::post('/security-checklists/{id}/complete', [SecurityChecklistController::class, 'complete']);
        Route::put('/security-checklists/items/{itemId}', [SecurityChecklistController::class, 'updateItem']);
        Route::post('/security-checklists/items/{itemId}/photos', [SecurityChecklistController::class, 'addPhoto']);
        Route::delete('/security-checklists/photos/{photoId}', [SecurityChecklistController::class, 'deletePhoto']);
    });

    // Analytics & Reports (Admin & Pimpinan)
    Route::middleware('role:admin,pimpinan')->group(function () {
        Route::get('/reports/guests', [ReportController::class, 'guests']);
        Route::get('/reports/security', [ReportController::class, 'security']);
        Route::post('/ai/analyze', [AiAnalysisController::class, 'analyze']);
    });

    // Master Data, User Management, Demo Webhook & Audit Logs (Admin Only)
    Route::middleware('role:admin')->group(function () {
        Route::post('/areas', [AreaController::class, 'store']);
        Route::post('/areas/bulk-delete', [AreaController::class, 'bulkDestroy']);
        Route::post('/areas/bulk-deactivate', [AreaController::class, 'bulkDeactivate']);
        Route::put('/areas/{id}', [AreaController::class, 'update']);
        Route::delete('/areas/{id}', [AreaController::class, 'destroy']);

        Route::post('/buildings', [BuildingController::class, 'store']);
        Route::get('/buildings/{id}', [BuildingController::class, 'show']);
        Route::put('/buildings/{id}', [BuildingController::class, 'update']);
        Route::delete('/buildings/{id}', [BuildingController::class, 'destroy']);

        Route::post('/floors', [FloorController::class, 'store']);
        Route::post('/floors/bulk-delete', [FloorController::class, 'bulkDestroy']);
        Route::post('/floors/bulk-deactivate', [FloorController::class, 'bulkDeactivate']);
        Route::put('/floors/{id}', [FloorController::class, 'update']);
        Route::delete('/floors/{id}', [FloorController::class, 'destroy']);

        Route::post('/security-officers', [SecurityOfficerController::class, 'store']);
        Route::post('/security-officers/bulk-delete', [SecurityOfficerController::class, 'bulkDestroy']);
        Route::post('/security-officers/bulk-deactivate', [SecurityOfficerController::class, 'bulkDeactivate']);
        Route::put('/security-officers/{id}', [SecurityOfficerController::class, 'update']);
        Route::delete('/security-officers/{id}', [SecurityOfficerController::class, 'destroy']);

        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::put('/users/{id}', [UserController::class, 'update']);
        Route::delete('/users/{id}', [UserController::class, 'destroy']);

        Route::post('/meeting-rooms/simulate-webhook', [MeetingRoomController::class, 'simulateWebhook']);
        Route::delete('/meeting-rooms/demo-data', [MeetingRoomController::class, 'clearDemoData']);

        Route::get('/audit-logs', function (Request $request) {
            $logs = AuditLog::with('user')->latest('created_at')->paginate($request->input('per_page', 25));
            return response()->json($logs);
        });
    });
});
