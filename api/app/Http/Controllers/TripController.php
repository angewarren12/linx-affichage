<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

class TripController extends Controller
{
    /**
     * Get real-time voyages for display.
     */
    public function getVoyages(Request $request)
    {
        $portCode = $request->query('port'); // DKR or GOR
        $mode = $request->query('mode', 'departures'); // departures, arrivals, or both
        $targetDate = $request->query('date'); // YYYY-MM-DD

        // Base query
        $query = DB::table('trips as t')
            ->join('ships as s', 't.ship_id', '=', 's.id')
            ->join('routes as r', 't.route_id', '=', 'r.id')
            ->join('ports as dp', 'r.departure_port_id', '=', 'dp.id')
            ->join('ports as ap', 'r.arrival_port_id', '=', 'ap.id')
            ->select(
                't.id',
                't.departure_time',
                't.arrival_time',
                't.status',
                't.available_seats_pax',
                's.name as ship_name',
                's.capacity_pax as ship_capacity',
                'dp.id as departure_port_id',
                'dp.name as departure_port_name',
                'dp.code as departure_port_code',
                'ap.id as arrival_port_id',
                'ap.name as arrival_port_name',
                'ap.code as arrival_port_code'
            );

        // Filter by port code if provided (e.g., port=DKR or port=GOR)
        if ($portCode) {
            $portCode = strtoupper($portCode);
            if ($mode === 'arrivals') {
                // If we want arrivals at this port
                $query->where('ap.code', $portCode);
            } else if ($mode === 'departures') {
                // If we want departures from this port (default)
                $query->where('dp.code', $portCode);
            } else {
                // Both: voyages originating or terminating at this port
                $query->where(function ($q) use ($portCode) {
                    $q->where('dp.code', $portCode)
                      ->orWhere('ap.code', $portCode);
                });
            }
        }

        // Determine date to filter
        if ($targetDate) {
            $query->whereDate('t.departure_time', $targetDate);
        } else {
            // Default logic: check if there are trips today
            $today = Carbon::today()->toDateString();
            
            // We clone the query to check today's count
            $todayCountQuery = clone $query;
            $hasTripsToday = $todayCountQuery->whereDate('t.departure_time', $today)->exists();

            if ($hasTripsToday) {
                // Filter by today + recent trips from last 2 hours (to keep recent departures visible)
                $twoHoursAgo = Carbon::now()->subHours(2)->toDateTimeString();
                $query->where('t.departure_time', '>=', $twoHoursAgo)
                      ->whereDate('t.departure_time', $today);
            } else {
                // Fallback for testing/demo: if no trips today, get the latest date that has trips
                $latestTrip = DB::table('trips')
                    ->orderBy('departure_time', 'desc')
                    ->first();
                
                if ($latestTrip) {
                    $latestDate = Carbon::parse($latestTrip->departure_time)->toDateString();
                    $query->whereDate('t.departure_time', $latestDate);
                }
            }
        }

        // Fetch results ordered by departure time
        $voyages = $query->orderBy('t.departure_time', 'asc')->get();

        // Format dates and response
        $formattedVoyages = $voyages->map(function ($voyage) {
            $depTime = Carbon::parse($voyage->departure_time);
            $arrTime = $voyage->arrival_time ? Carbon::parse($voyage->arrival_time) : null;
            
            // Format status labels for airport display
            $statusLabel = $this->getStatusLabel($voyage->status);
            
            return [
                'id' => $voyage->id,
                'time' => $depTime->format('H:i'),
                'date' => $depTime->format('d/m/Y'),
                'departure_datetime' => $voyage->departure_time,
                'arrival_time' => $arrTime ? $arrTime->format('H:i') : null,
                'route' => "{$voyage->departure_port_name} ➔ {$voyage->arrival_port_name}",
                'departure_port' => $voyage->departure_port_name,
                'departure_code' => $voyage->departure_port_code,
                'arrival_port' => $voyage->arrival_port_name,
                'arrival_code' => $voyage->arrival_port_code,
                'ship' => $voyage->ship_name,
                'capacity' => $voyage->ship_capacity,
                'available_seats' => $voyage->available_seats_pax,
                'status' => $voyage->status,
                'status_label' => $statusLabel['text'],
                'status_color' => $statusLabel['color'],
                'status_class' => $statusLabel['class'],
            ];
        });

        return response()->json([
            'success' => true,
            'server_time' => Carbon::now()->format('H:i:s'),
            'server_date' => Carbon::now()->isoFormat('D MMMM YYYY'),
            'port_filtered' => $portCode ?: 'ALL',
            'mode' => $mode,
            'count' => $formattedVoyages->count(),
            'data' => $formattedVoyages
        ]);
    }

    /**
     * Get display settings from counter_settings table.
     */
    public function getSettings()
    {
        $settings = DB::table('counter_settings')->get();
        $formattedSettings = [];
        
        foreach ($settings as $setting) {
            $formattedSettings[$setting->setting_key] = $setting->setting_value;
        }

        // Add defaults if missing
        $defaults = [
            'default_refresh_seconds' => '2',
            'theme_primary_color' => '#005baa',
            'screen_title' => 'LMDG - Dakar Gorée',
            'screen_subtitle' => 'Affichage des Traversées en Temps Réel',
        ];

        $finalSettings = array_merge($defaults, $formattedSettings);

        return response()->json([
            'success' => true,
            'settings' => $finalSettings
        ]);
    }

    /**
     * Map database statuses to human-readable labels and CSS styles.
     */
    private function getStatusLabel($status)
    {
        switch (strtolower($status)) {
            case 'boarding':
            case 'embarquement':
                return ['text' => 'EMBARQUEMENT', 'color' => '#2ec4b6', 'class' => 'status-boarding'];
            case 'departed':
            case 'parti':
                return ['text' => 'PARTI', 'color' => '#6c757d', 'class' => 'status-departed'];
            case 'delayed':
            case 'retardé':
                return ['text' => 'RETARDÉ', 'color' => '#ff9f1c', 'class' => 'status-delayed'];
            case 'cancelled':
            case 'annulé':
                return ['text' => 'ANNULÉ', 'color' => '#e71d36', 'class' => 'status-cancelled'];
            case 'scheduled':
            case 'programmé':
            case 'active':
                return ['text' => 'CONFIRMÉ', 'color' => '#00b4d8', 'class' => 'status-confirmed'];
            default:
                return ['text' => strtoupper($status), 'color' => '#00b4d8', 'class' => 'status-default'];
        }
    }
}
