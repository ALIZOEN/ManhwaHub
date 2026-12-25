(() => {
  "use strict";
  const cfg = window.MH_BACKEND_CONFIG || {};
  const configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase?.createClient);
  const client = configured ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  }) : null;
  const HISTORY_KEY = "manhwahub.history.v3";
  const FAVORITES_KEY = "manhwahub.favorites.v2";
  const parse = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };

  async function currentUser() {
    if (!client) return null;
    const { data, error } = await client.auth.getUser();
    if (error) return null;
    return data.user || null;
  }

  async function pullLibrary() {
    if (!client) return false;
    const user = await currentUser();
    if (!user) return false;
    const { data, error } = await client.from("user_library")
      .select("favorites,history,updated_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return false;
    if (Array.isArray(data.favorites)) localStorage.setItem(FAVORITES_KEY, JSON.stringify(data.favorites));
    if (Array.isArray(data.history)) localStorage.setItem(HISTORY_KEY, JSON.stringify(data.history));
    return true;
  }

  let syncTimer = 0;
  let syncWaiters = [];
  let syncInFlight = false;
  function syncLibrary() {
    if (!client) return Promise.resolve(false);
    return new Promise((resolve, reject) => {
      syncWaiters.push({ resolve, reject });
      clearTimeout(syncTimer);
      syncTimer = setTimeout(flushLibrarySync, 500);
    });
  }
  async function flushLibrarySync() {
    if (syncInFlight) {
      syncTimer = setTimeout(flushLibrarySync, 250);
      return;
    }
    syncInFlight = true;
    const waiters = syncWaiters.splice(0);
    try {
      const user = await currentUser();
      if (!user) {
        waiters.forEach(waiter => waiter.resolve(false));
        return;
      }
      const favorites = parse(FAVORITES_KEY);
      const history = parse(HISTORY_KEY);
      const row = {
        user_id: user.id,
        favorites: Array.isArray(favorites) ? favorites : [],
        history: Array.isArray(history) ? history.slice(0, 100) : [],
        updated_at: new Date().toISOString()
      };
      const { error } = await client.from("user_library").upsert(row, { onConflict: "user_id" });
      if (error) throw error;
      waiters.forEach(waiter => waiter.resolve(true));
    } catch (error) {
      waiters.forEach(waiter => waiter.reject(error));
    } finally {
      syncInFlight = false;
      if (syncWaiters.length) {
        clearTimeout(syncTimer);
        syncTimer = setTimeout(flushLibrarySync, 250);
      }
    }
  }

  async function trackView(manhwaId) {
    if (!client || cfg.enableAnalytics === false) return false;
    const key = `mh.viewed.${manhwaId}`;
    const last = Number(sessionStorage.getItem(key) || 0);
    // Avoid counting quick refreshes as repeated views. No IP or personal identifiers are stored.
    if (Date.now() - last < 30 * 60 * 1000) return false;
    const { error } = await client.from("manhwa_views").insert({ manhwa_id: String(manhwaId) });
    if (error) throw error;
    sessionStorage.setItem(key, String(Date.now()));
    return true;
  }

  async function getPopularIds(limit = 8) {
    if (!client) return [];
    const { data, error } = await client.from("popular_manhwas")
      .select("manhwa_id,views")
      .order("views", { ascending: false })
      .limit(Math.max(1, Math.min(20, Number(limit) || 8)));
    if (error) throw error;
    return (data || []).map(row => String(row.manhwa_id));
  }

  async function getViewCount(manhwaId) {
    if (!client) return null;
    const { data, error } = await client.from("popular_manhwas")
      .select("views").eq("manhwa_id", String(manhwaId)).maybeSingle();
    if (error) throw error;
    return Number(data?.views || 0);
  }

  window.MHBackend = Object.freeze({
    isConfigured: configured,
    isAuthConfigured: configured,
    client,
    currentUser,
    pullLibrary,
    syncLibrary,
    trackView,
    getPopularIds,
    getViewCount
  });
})();
