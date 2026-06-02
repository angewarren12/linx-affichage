import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './App.css';

// Base URL of the local Laravel API
const API_BASE_URL = 'http://localhost:8000/api';

function App() {
  // Screen and layout settings
  const [currentPort, setCurrentPort] = useState('DKR'); // DKR (Dakar) or GOR (Gorée)
  const [displayMode, setDisplayMode] = useState('split'); // 'split' (side-by-side) or 'combined' (single chronological list)
  const [targetDate, setTargetDate] = useState(''); // Empty means auto-detect latest/today

  // Data states
  const [settings, setSettings] = useState({
    theme_primary_color: '#005baa',
    screen_title: 'LMDG',
    screen_subtitle: 'Liaison Maritime Dakar-Gorée',
    default_refresh_seconds: '2',
  });
  const [departures, setDepartures] = useState([]);
  const [arrivals, setArrivals] = useState([]);
  const [combinedVoyages, setCombinedVoyages] = useState([]);
  const [serverInfo, setServerInfo] = useState({ time: '', date: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Time state for the high-precision digital clock
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');

  // UI state
  const [showSettings, setShowSettings] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);

  // Pagination states for overflow handling (机场滚动翻页效果)
  const [depPage, setDepPage] = useState(0);
  const [arrPage, setArrPage] = useState(0);
  const [combPage, setCombPage] = useState(0);

  const ITEMS_PER_PAGE_SPLIT = 7; // Max items shown at once in split columns
  const ITEMS_PER_PAGE_COMBINED = 9; // Max items shown at once in combined view

  // Ref to hold polling interval
  const pollingRef = useRef(null);

  // Real-time clock update (browser-side for fluidity)
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      // Format time: HH:MM:SS
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      setTimeStr(`${hours}:${minutes}:${seconds}`);

      // Format date: Lundi 1 Juin 2026
      const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
      setDateStr(now.toLocaleDateString('fr-FR', options));
    };

    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch initial settings
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await axios.get(`${API_BASE_URL}/settings`);
        if (response.data.success) {
          setSettings(response.data.settings);
        }
      } catch (err) {
        console.warn("Could not load backend settings, using defaults.", err);
      }
    };
    fetchSettings();
  }, []);

  // Fetch voyages data (Polling)
  const fetchVoyages = async () => {
    try {
      const params = {
        port: currentPort,
        date: targetDate || undefined
      };

      // 1. Fetch departures for this port
      const depResponse = await axios.get(`${API_BASE_URL}/voyages`, {
        params: { ...params, mode: 'departures' }
      });

      // 2. Fetch arrivals for this port
      const arrResponse = await axios.get(`${API_BASE_URL}/voyages`, {
        params: { ...params, mode: 'arrivals' }
      });

      // 3. Fetch combined (both) for this port
      const combResponse = await axios.get(`${API_BASE_URL}/voyages`, {
        params: { ...params, mode: 'both' }
      });

      if (depResponse.data.success && arrResponse.data.success && combResponse.data.success) {
        setDepartures(depResponse.data.data);
        setArrivals(arrResponse.data.data);
        setCombinedVoyages(combResponse.data.data);
        setServerInfo({
          time: depResponse.data.server_time,
          date: depResponse.data.server_date
        });
        setApiConnected(true);
        setError(null);
      }
    } catch (err) {
      console.error("API Fetch Error:", err);
      setApiConnected(false);
      setError("Erreur de connexion avec le serveur d'affichage.");
    } finally {
      setLoading(false);
    }
  };

  // Trigger fetch when parameters change, and setup polling
  useEffect(() => {
    fetchVoyages();

    // Clear previous polling
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
    }

    // Set polling interval based on settings (default 2s)
    const intervalSecs = parseFloat(settings.default_refresh_seconds) || 2;
    pollingRef.current = setInterval(fetchVoyages, intervalSecs * 1000);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [currentPort, targetDate, settings.default_refresh_seconds]);

  // Pagination / Auto-scroll cycling effect
  useEffect(() => {
    const cyclePages = setInterval(() => {
      // Departures paging
      setDepPage((prev) => {
        const maxPage = Math.ceil(departures.length / ITEMS_PER_PAGE_SPLIT);
        return maxPage <= 1 ? 0 : (prev + 1) % maxPage;
      });

      // Arrivals paging
      setArrPage((prev) => {
        const maxPage = Math.ceil(arrivals.length / ITEMS_PER_PAGE_SPLIT);
        return maxPage <= 1 ? 0 : (prev + 1) % maxPage;
      });

      // Combined paging
      setCombPage((prev) => {
        const maxPage = Math.ceil(combinedVoyages.length / ITEMS_PER_PAGE_COMBINED);
        return maxPage <= 1 ? 0 : (prev + 1) % maxPage;
      });
    }, 6000); // Shift page every 6 seconds for comfortable reading

    return () => clearInterval(cyclePages);
  }, [departures.length, arrivals.length, combinedVoyages.length]);

  // Reset pages when port/date shifts
  useEffect(() => {
    setDepPage(0);
    setArrPage(0);
    setCombPage(0);
  }, [currentPort, targetDate, displayMode]);

  // Paged items slicing
  const displayedDeps = departures.slice(depPage * ITEMS_PER_PAGE_SPLIT, (depPage + 1) * ITEMS_PER_PAGE_SPLIT);
  const displayedArrs = arrivals.slice(arrPage * ITEMS_PER_PAGE_SPLIT, (arrPage + 1) * ITEMS_PER_PAGE_SPLIT);
  const displayedCombs = combinedVoyages.slice(combPage * ITEMS_PER_PAGE_COMBINED, (combPage + 1) * ITEMS_PER_PAGE_COMBINED);

  return (
    <div className="app-container">
      {/* HEADER SECTION */}
      <header className="display-header">
        <div className="logo-section">
          <div className="lmdg-badge-logo">LMDG</div>
          <div className="logo-text-title">
            <h1>{settings.screen_title || 'LMDG'}</h1>
            <span>{settings.screen_subtitle || 'Gare Maritime'}</span>
          </div>
        </div>

        <div className="title-section">
          <h2 className="terminal-title">
            Terminal {currentPort === 'DKR' ? 'Dakar' : 'Gorée'}
          </h2>
          <div className="terminal-subtitle">Tableau d'Affichage en Temps Réel</div>
        </div>

        <div className="info-section">
          <div className="flag-container">
            <button className="settings-trigger" onClick={() => setShowSettings(!showSettings)}>
              Configuration ⚙️
            </button>

            {/* Elegant CSS Senegal Flag */}
            <div className="senegal-flag-mini" title="Sénégal">
              <div className="flag-stripe flag-green"></div>
              <div className="flag-stripe flag-yellow">
                <span className="flag-star">★</span>
              </div>
              <div className="flag-stripe flag-red"></div>
            </div>
          </div>

          <div className="digital-clock-container">
            <div className="clock-time">{timeStr}</div>
            <div className="clock-date">{dateStr}</div>
          </div>
        </div>
      </header>

      {/* FLOATING CONFIGURATION HUB */}
      {showSettings && (
        <div className="settings-panel">
          <h3>Paramètres d'Affichage</h3>

          <div className="setting-group">
            <label>Gare Maritime (Écran actuel)</label>
            <select value={currentPort} onChange={(e) => setCurrentPort(e.target.value)}>
              <option value="DKR">Gare Maritime de Dakar (Départs vers Gorée)</option>
              <option value="GOR">Gare Maritime de Gorée (Départs vers Dakar)</option>
            </select>
          </div>

          <div className="setting-group">
            <label>Mode de Layout</label>
            <select value={displayMode} onChange={(e) => setDisplayMode(e.target.value)}>
              <option value="split">Côte-à-Côte (Départs et Arrivées séparés)</option>
              <option value="combined">Combiné Chronologique (Toutes traversées)</option>
            </select>
          </div>

          <div className="setting-group">
            <label>Date de simulation</label>
            <select value={targetDate} onChange={(e) => setTargetDate(e.target.value)}>
              <option value="">Aujourd'hui (Auto-détection)</option>
              <option value="2026-05-17">17 Mai 2026 (Données Test)</option>
              <option value="2026-05-22">22 Mai 2026 (Données Test)</option>
              <option value="2026-05-30">30 Mai 2026 (Données Test)</option>
            </select>
          </div>

          <div className="sync-status-indicator">
            <div className={`status-dot ${apiConnected ? '' : 'disconnected'}`} style={{ backgroundColor: apiConnected ? '#2ec4b6' : '#ff0054' }}></div>
            <span>
              {apiConnected
                ? `Connecté - Refresh ${settings.default_refresh_seconds}s`
                : 'Erreur de connexion API'}
            </span>
          </div>
        </div>
      )}

      {/* ERROR MESSAGE BAR */}
      {error && (
        <div style={{
          background: 'rgba(255, 0, 84, 0.2)',
          border: '1px solid #ff0054',
          color: '#ffffff',
          padding: '10px 20px',
          borderRadius: '5px',
          marginBottom: '15px',
          textAlign: 'center',
          fontSize: '14px',
          fontWeight: 600,
          letterSpacing: '1px'
        }}>
          ⚠️ {error} - Tentative de reconnexion automatique en cours...
        </div>
      )}

      {/* DISPLAY BODY LAYOUTS */}
      <div className="display-body">
        {loading ? (
          <div className="no-trips-container">
            <div className="status-dot" style={{ width: '40px', height: '40px', backgroundColor: 'var(--lmdg-neon)', margin: '0 auto 20px' }}></div>
            <div style={{ fontSize: '18px', letterSpacing: '2px' }}>CHARGEMENT DES DONNÉES DE DÉPART...</div>
          </div>
        ) : displayMode === 'split' ? (
          /* SPLIT SIDE-BY-SIDE LAYOUT */
          <>
            {/* DEPARTURES PANEL */}
            <div className="board-column">
              <div className="board-column-header">
                <h2>
                  ✈ DÉPARTS / DEPARTURES
                </h2>
                {departures.length > ITEMS_PER_PAGE_SPLIT && (
                  <span className="board-badge">
                    PAGE {depPage + 1}/{Math.ceil(departures.length / ITEMS_PER_PAGE_SPLIT)}
                  </span>
                )}
              </div>
              <div className="table-row-container">
                {departures.length === 0 ? (
                  <div className="no-trips-container">
                    <div className="no-trips-icon">⚓</div>
                    <div>Aucun départ prévu pour ce jour</div>
                  </div>
                ) : (
                  <table className="airport-table">
                    <thead>
                      <tr>
                        <th>Heure</th>
                        <th>Destination</th>
                        <th>Navire</th>
                        <th>Places</th>
                        <th style={{ textAlign: 'right' }}>Statut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedDeps.map((voyage) => (
                        <tr key={voyage.id} className="airport-row">
                          <td className="col-time">{voyage.time}</td>
                          <td className="col-destination">{voyage.arrival_port}</td>
                          <td className="col-ship">{voyage.ship}</td>
                          <td className="col-seats">
                            {voyage.available_seats > 0 ? voyage.available_seats : 'COMPLET'}
                          </td>
                          <td className="col-status">
                            <span className={`status-pill ${voyage.status_class}`}>
                              {voyage.status_label}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* ARRIVALS PANEL */}
            <div className="board-column">
              <div className="board-column-header">
                <h2>
                  ⚓ ARRIVÉES / ARRIVALS
                </h2>
                {arrivals.length > ITEMS_PER_PAGE_SPLIT && (
                  <span className="board-badge">
                    PAGE {arrPage + 1}/{Math.ceil(arrivals.length / ITEMS_PER_PAGE_SPLIT)}
                  </span>
                )}
              </div>
              <div className="table-row-container">
                {arrivals.length === 0 ? (
                  <div className="no-trips-container">
                    <div className="no-trips-icon">⚓</div>
                    <div>Aucune arrivée prévue pour ce jour</div>
                  </div>
                ) : (
                  <table className="airport-table">
                    <thead>
                      <tr>
                        <th>Heure</th>
                        <th>Provenance</th>
                        <th>Navire</th>
                        <th>Places</th>
                        <th style={{ textAlign: 'right' }}>Statut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedArrs.map((voyage) => (
                        <tr key={voyage.id} className="airport-row">
                          <td className="col-time">{voyage.time}</td>
                          <td className="col-destination">{voyage.departure_port}</td>
                          <td className="col-ship">{voyage.ship}</td>
                          <td className="col-seats">
                            {voyage.available_seats > 0 ? voyage.available_seats : 'COMPLET'}
                          </td>
                          <td className="col-status">
                            <span className={`status-pill ${voyage.status_class}`}>
                              {voyage.status_label}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        ) : (
          /* COMBINED CHRONOLOGICAL LAYOUT */
          <div className="board-column">
            <div className="board-column-header">
              <h2>
                ⚓ TRAVERSÉES DU JOUR / DAILY CROSSINGS
              </h2>
              {combinedVoyages.length > ITEMS_PER_PAGE_COMBINED && (
                <span className="board-badge">
                  PAGE {combPage + 1}/{Math.ceil(combinedVoyages.length / ITEMS_PER_PAGE_COMBINED)}
                </span>
              )}
            </div>
            <div className="table-row-container">
              {combinedVoyages.length === 0 ? (
                <div className="no-trips-container">
                  <div className="no-trips-icon">⚓</div>
                  <div>Aucune traversée prévue pour ce jour</div>
                </div>
              ) : (
                <table className="airport-table">
                  <thead>
                    <tr>
                      <th>Heure</th>
                      <th>Trajet</th>
                      <th>Navire</th>
                      <th>Places Disponibles</th>
                      <th style={{ textAlign: 'right' }}>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedCombs.map((voyage) => {
                      const isDeparture = voyage.departure_code === currentPort;
                      return (
                        <tr key={voyage.id} className="airport-row">
                          <td className="col-time">{voyage.time}</td>
                          <td className="col-destination">
                            <span style={{ color: isDeparture ? '#00bbf9' : '#00f5d4', marginRight: '10px' }}>
                              {isDeparture ? 'DÉPART ➔' : 'ARRIVÉE ➔'}
                            </span>
                            {voyage.route}
                          </td>
                          <td className="col-ship">{voyage.ship}</td>
                          <td className="col-seats">
                            {voyage.available_seats > 0 ? voyage.available_seats : 'COMPLET'}
                          </td>
                          <td className="col-status">
                            <span className={`status-pill ${voyage.status_class}`}>
                              {voyage.status_label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SCROLLING INFORMATION TICKER */}
      <footer className="display-footer">
        <div className="ticker-label">LMDG INFO</div>
        <div className="ticker-wrap">
          <div className="ticker-move">
            <span className="ticker-item">⚓ Liaison Maritime Dakar-Gorée : Veuillez vous présenter à l'embarquement 15 minutes avant le départ.</span>
            <span className="ticker-item">⭐ Port du gilet de sauvetage obligatoire pour tous les passagers durant la traversée.</span>
            <span className="ticker-item">📞 Service client LMDG : +221 33 821 26 26 - Bon voyage à tous nos passagers !</span>
            <span className="ticker-item">⏰ Les horaires sont susceptibles d'être modifiés selon les conditions météorologiques.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
