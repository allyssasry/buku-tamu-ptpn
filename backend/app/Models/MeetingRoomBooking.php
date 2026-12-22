<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class MeetingRoomBooking extends Model
{
    use HasFactory;

    protected $fillable = [
        'external_id',
        'room_name',
        'room_capacity',
        'floor',
        'company',
        'regional',
        'booking_date',
        'start_time',
        'end_time',
        'title',
        'division',
        'meeting_type',
        'status',
        'participants_count',
        'pic_name',
        'pic_phone',
        'notes',
        'source',
        'raw_payload',
        'synced_at',
    ];

    protected $casts = [
        'booking_date' => 'date:Y-m-d',
        'room_capacity' => 'integer',
        'participants_count' => 'integer',
        'raw_payload' => 'array',
        'synced_at' => 'datetime',
    ];
}
