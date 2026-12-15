<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SecurityCheckPhoto extends Model
{
    use HasFactory;

    protected $fillable = [
        'check_item_id',
        'photo',
        'caption',
    ];

    public function item()
    {
        return $this->belongsTo(SecurityCheckItem::class, 'check_item_id');
    }
}
