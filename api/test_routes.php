<?php

// Boot Laravel
require __DIR__.'/vendor/autoload.php';
$app = require_once __DIR__.'/bootstrap/app.php';

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Create a mock request for /api/voyages
$request = Request::create('/api/voyages', 'GET');

try {
    $kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
    $response = $kernel->handle($request);
    
    echo "STATUS CODE: " . $response->getStatusCode() . "\n";
    echo "CONTENT: \n";
    echo substr($response->getContent(), 0, 1000) . "\n";
} catch (Exception $e) {
    echo "EXCEPTION: " . $e->getMessage() . "\n";
    echo "TRACE: " . $e->getTraceAsString() . "\n";
}
