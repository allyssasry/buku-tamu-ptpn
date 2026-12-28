<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SecurityCheckItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'session_id',
        'area_id',
        'location_name',
        'sort_order',
        'is_checked',
        'condition_status',
        'description',
        'checked_at',
        'checked_by_name',
    ];

    protected $casts = [
        'is_checked' => 'boolean',
        'sort_order' => 'integer',
        'checked_at' => 'datetime',
    ];

    public function session()
    {
        return $this->belongsTo(SecurityCheckSession::class, 'session_id');
    }

    public function area()
    {
        return $this->belongsTo(Area::class);
    }

    public function photos()
    {
        return $this->hasMany(SecurityCheckPhoto::class, 'check_item_id')->orderBy('id');
    }
}
