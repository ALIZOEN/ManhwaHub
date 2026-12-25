(() => {
  "use strict";
  const ACCOUNTS_KEY = "manhwahub.local.accounts.v1";
  const SESSION_KEY = "manhwahub.local.session.v1";
  const $ = selector => document.querySelector(selector);
  const backend = window.MHBackend;
  const remote = Boolean(backend?.isAuthConfigured && backend.client);
  let recoveryMode = false;

  const message = (text, type = "info") => {
    const el = $("#account-message");
    if (!el) return;
    el.textContent = text;
    el.className = `account-message ${type}`;
  };
  const validEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
  const read = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const bytesToBase64 = bytes => btoa(String.fromCharCode(...bytes));
  const base64ToBytes = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const randomSalt = () => { const bytes = new Uint8Array(16); window.crypto.getRandomValues(bytes); return bytes; };

  async function derive(password, salt, iterations = 210000) {
    if (!window.crypto?.subtle) throw new Error("برای ساخت حساب محلی از Chrome یا Edge به‌روز و آدرس localhost استفاده کن.");
    const material = await window.crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await window.crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, material, 256);
    return new Uint8Array(bits);
  }
  function safeEqual(a, b) { if (a.length !== b.length) return false; let diff = 0; for (let i=0;i<a.length;i++) diff |= a[i] ^ b[i]; return diff === 0; }
  function accounts() { const value = read(ACCOUNTS_KEY); return Array.isArray(value) ? value : []; }

  function showMode(mode) {
    const signup = mode === "signup";
    $("#signup-form").hidden = !signup;
    $("#login-form").hidden = signup;
    $("#reset-password-form").hidden = true;
    $("#show-signup").classList.toggle("active", signup);
    $("#show-login").classList.toggle("active", !signup);
    $("#show-signup").setAttribute("aria-selected", String(signup));
    $("#show-login").setAttribute("aria-selected", String(!signup));
    message("");
  }

  async function renderSession() {
    let user = null;
    if (remote) {
      const { data, error } = await backend.client.auth.getSession();
      if (!error) user = data.session?.user || null;
    }
    if (!user) {
      const session = read(SESSION_KEY);
      if (session?.email && session.expiresAt > Date.now()) {
        user = { email: session.email, user_metadata: { nickname: session.nickname } };
      } else if (session) localStorage.removeItem(SESSION_KEY);
    }
    const active = Boolean(user?.email);
    $("#account-session").hidden = !active;
    $("#account-auth-forms").hidden = active || recoveryMode;
    $("#reset-password-form").hidden = !recoveryMode;
    if (active) {
      const nickname = user.user_metadata?.nickname || user.user_metadata?.full_name || "";
      $("#account-session-email").textContent = user.email;
      const profileInput = $("#profile-nickname");
      if (profileInput && document.activeElement !== profileInput) profileInput.value = nickname;
    }
  }

  function createLocalSession(account) {
    write(SESSION_KEY, { email: account.email, nickname: account.nickname, expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 });
  }

  $("#show-signup").addEventListener("click", () => showMode("signup"));
  $("#show-login").addEventListener("click", () => showMode("login"));

  $("#signup-continue").addEventListener("click", () => {
    const email = $("#signup-email").value.trim().toLowerCase();
    if (!validEmail(email)) { message("یک آدرس ایمیل معتبر وارد کن.", "error"); $("#signup-email").focus(); return; }
    if (!remote && accounts().some(account => account.email === email)) { message("برای این ایمیل حساب محلی وجود دارد؛ از بخش ورود استفاده کن.", "error"); return; }
    $("#signup-email-preview").textContent = email;
    $("#signup-email-step").hidden = true;
    $("#signup-password-step").hidden = false;
    $("#signup-password").focus();
    message("");
  });
  $("#change-signup-email").addEventListener("click", () => {
    $("#signup-password-step").hidden = true;
    $("#signup-email-step").hidden = false;
    $("#signup-email").focus();
    message("");
  });

  $("#signup-form").addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("#signup-email").value.trim().toLowerCase();
    const nickname = $("#signup-nickname").value.trim();
    const password = $("#signup-password").value;
    const repeat = $("#signup-password-repeat").value;
    if (!validEmail(email)) return message("آدرس ایمیل معتبر نیست.", "error");
    if (nickname.length < 2) return message("نام نمایشی باید حداقل دو نویسه باشد.", "error");
    if (password.length < 8) return message("رمز عبور باید دست‌کم ۸ نویسه داشته باشد.", "error");
    if (password !== repeat) return message("تکرار رمز عبور مطابقت ندارد.", "error");
    if (!$("#signup-terms").checked) return message("برای ساخت حساب، پذیرش قوانین لازم است.", "error");
    const button = $("#signup-form button[type=submit]");
    button.disabled = true;
    button.textContent = "در حال ساخت حساب...";
    try {
      if (remote) {
        const { data, error } = await backend.client.auth.signUp({
          email, password,
          options: { data: { nickname }, emailRedirectTo: `${location.origin}${location.pathname}` }
        });
        if (error) throw error;
        $("#signup-password").value = "";
        $("#signup-password-repeat").value = "";
        if (data.session) {
          await backend.pullLibrary();
          await renderSession();
          message("حساب ساخته شد و وارد شدی.", "success");
        } else {
          message("حساب ساخته شد. لینک تأیید برای ایمیلت فرستاده شد؛ پس از تأیید وارد شو.", "success");
        }
      } else {
        if (accounts().some(item => item.email === email)) throw new Error("برای این ایمیل حسابی وجود دارد.");
        const salt = randomSalt();
        const hash = await derive(password, salt);
        const account = { email, nickname, salt: bytesToBase64(salt), passwordHash: bytesToBase64(hash), iterations: 210000, createdAt: new Date().toISOString() };
        const all = accounts(); all.push(account); write(ACCOUNTS_KEY, all); createLocalSession(account);
        $("#signup-password").value = ""; $("#signup-password-repeat").value = "";
        await renderSession();
        message("حساب محلی ساخته شد و در همین مرورگر قابل استفاده است.", "success");
      }
    } catch (error) {
      message(error.message || "ساخت حساب انجام نشد.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "ساخت حساب کاربری";
    }
  });

  $("#login-form").addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("#login-email").value.trim().toLowerCase();
    const password = $("#login-password").value;
    if (!validEmail(email) || !password) return message("ایمیل و رمز عبور را بررسی کن.", "error");
    const button = $("#login-form button[type=submit]");
    button.disabled = true;
    button.textContent = "در حال ورود...";
    try {
      if (remote) {
        const { data, error } = await backend.client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await backend.pullLibrary();
        await renderSession();
        $("#login-password").value = "";
        message("با موفقیت وارد شدی.", "success");
      } else {
        const account = accounts().find(item => item.email === email);
        if (!account) throw new Error("حسابی با این ایمیل در این مرورگر پیدا نشد.");
        const actual = await derive(password, base64ToBytes(account.salt), Number(account.iterations) || 210000);
        if (!safeEqual(actual, base64ToBytes(account.passwordHash))) throw new Error("رمز عبور درست نیست.");
        createLocalSession(account);
        await renderSession();
        $("#login-password").value = "";
        message("با موفقیت وارد شدی.", "success");
      }
    } catch (error) {
      message(error.message || "ورود انجام نشد.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "ورود به حساب";
    }
  });

  $("#forgot-password")?.addEventListener("click", async () => {
    const email = $("#login-email").value.trim().toLowerCase();
    if (!validEmail(email)) return message("ابتدا ایمیل حسابت را وارد کن.", "error");
    if (!remote) return message("بازیابی از طریق ایمیل پس از اتصال سرویس حساب کاربری فعال می‌شود.", "error");
    try {
      const { error } = await backend.client.auth.resetPasswordForEmail(email, {
        redirectTo: `${location.origin}${location.pathname}?reset=1`
      });
      if (error) throw error;
      message("لینک بازیابی رمز به ایمیلت فرستاده شد.", "success");
    } catch (error) { message(error.message || "ارسال لینک بازیابی انجام نشد.", "error"); }
  });

  $("#reset-password-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const password = $("#new-password").value, repeat = $("#new-password-repeat").value;
    if (password.length < 8) return message("رمز جدید باید دست‌کم ۸ نویسه داشته باشد.", "error");
    if (password !== repeat) return message("تکرار رمز جدید مطابقت ندارد.", "error");
    if (!remote) return message("سرویس حساب کاربری متصل نیست.", "error");
    try {
      const { error } = await backend.client.auth.updateUser({ password });
      if (error) throw error;
      recoveryMode = false;
      $("#new-password").value = ""; $("#new-password-repeat").value = "";
      await renderSession();
      message("رمز عبور با موفقیت تغییر کرد.", "success");
    } catch (error) { message(error.message || "تغییر رمز انجام نشد.", "error"); }
  });

  $("#account-profile-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const nickname = $("#profile-nickname").value.trim();
    if (nickname.length < 2) return message("نام نمایشی باید دست‌کم دو نویسه باشد.", "error");
    try {
      if (remote) {
        const { error } = await backend.client.auth.updateUser({ data: { nickname } });
        if (error) throw error;
      } else {
        const session = read(SESSION_KEY);
        if (!session?.email) throw new Error("ابتدا وارد حساب شو.");
        const all = accounts();
        const account = all.find(item => item.email === session.email);
        if (!account) throw new Error("اطلاعات حساب محلی پیدا نشد.");
        account.nickname = nickname;
        write(ACCOUNTS_KEY, all);
        session.nickname = nickname;
        write(SESSION_KEY, session);
      }
      await renderSession();
      message("پروفایل ذخیره شد.", "success");
    } catch (error) {
      message(error.message || "ذخیره پروفایل انجام نشد.", "error");
    }
  });

  $("#account-logout").addEventListener("click", async () => {
    if (remote) {
      const { error } = await backend.client.auth.signOut();
      if (error) message(error.message || "خروج انجام نشد.", "error");
    }
    localStorage.removeItem(SESSION_KEY);
    recoveryMode = false;
    await renderSession();
    showMode("signup");
    message("از حساب خارج شدی.", "success");
  });

  if (remote) {
    backend.client.auth.onAuthStateChange(async event => {
      if (event === "PASSWORD_RECOVERY") {
        recoveryMode = true;
        await renderSession();
        message("رمز عبور جدید را وارد کن.", "info");
      } else if (event === "SIGNED_IN") {
        await backend.pullLibrary().catch(() => {});
        await renderSession();
      } else if (event === "SIGNED_OUT") await renderSession();
    });
  }

  const params = new URLSearchParams(location.search);
  if (params.get("reset") === "1") recoveryMode = true;
  renderSession().then(() => {
    if (!recoveryMode) showMode("signup");
  });
})();
