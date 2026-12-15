<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SecurityCheckSession extends Model
{
    use HasFactory;

    protected $fillable = [
        'building_id',
        'building_name',
        'floor',
        'security_id',
        'officer_name',
        'shift',
        'checked_date',
        'started_at',
        'completed_at',
        'status',
        'total_items',
        'checked_items',
        'notes',
    ];

    protected $casts = [
        'checked_date' => 'date:Y-m-d',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
        'total_items' => 'integer',
        'checked_items' => 'integer',
    ];

    public function building()
    {
        return $this->belongsTo(Building::class);
    }

    public function security()
    {
        return $this->belongsTo(User::class, 'security_id');
    }

    public function items()
    {
        return $this->hasMany(SecurityCheckItem::class, 'session_id')->orderBy('sort_order')->orderBy('id');
    }
}
