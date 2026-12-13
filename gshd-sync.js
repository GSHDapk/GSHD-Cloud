(function () {
  "use strict";

  const config = {
    apiKey: "AIzaSyC59qq7JGlnih47iWIxKm8csYnoE2mSFo8",
    authDomain: "gshd-d7843.firebaseapp.com",
    databaseURL: "https://gshd-d7843-default-rtdb.firebaseio.com",
    projectId: "gshd-d7843",
    storageBucket: "gshd-d7843.firebasestorage.app",
    messagingSenderId: "458559276692",
    appId: "1:458559276692:web:0a5711f682ff9241f65681"
  };

  const ranks = [
    "GSHD Aslan",
    "GSHD Sarı Kırmızı",
    "GSHD Tribün Sevdalısı",
    "GSHD Cefakâr",
    "GSHD Sadık Taraftar",
    "GSHD Galatasaray Fedaisi",
    "GSHD Sıkı Hayran",
    "GSHD Süper Hayran",
    "GSHD Arma Sevdalısı",
    "GSHD Neferi",
    "GSHD Emektarı",
    "GSHD Efsanesi"
  ];

  const allowedKeys = [
    "gshd_favorites",
    "gshd_exclusive_tour_completed_v1",
    "gshd_preferences"
  ];

  let auth, db, uid;
  let member = null;
  let override = null;

  function getLocal(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function setLocal(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {}
  }

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async function init() {

    const base =
      "https://www.gstatic.com/firebasejs/10.12.5/";

    if (!window.firebase) {
      await loadScript(base + "firebase-app-compat.js");
    }

    if (!firebase.auth) {
      await loadScript(base + "firebase-auth-compat.js");
    }

    if (!firebase.database) {
      await loadScript(base + "firebase-database-compat.js");
    }

    const app = firebase.apps.find(
      a => a.options.projectId === config.projectId
    ) || firebase.initializeApp(config, "GSHDCloud");

    auth = app.auth();
    db = app.database();

    await new Promise((resolve, reject) => {
      const unsubscribe = auth.onAuthStateChanged(
        user => {
          unsubscribe();
          resolve(user);
        },
        reject
      );
    });

    if (!auth.currentUser) {
      await auth.signInAnonymously();
    }

    uid = auth.currentUser.uid;

    await migrate();
    await syncProfile();
    await restoreBackups();

    db.ref("gshdCloud/members/" + uid)
      .on("value", snapshot => {
        member = snapshot.val();
        notify();
      });

    db.ref("gshdCloud/rankOverrides/" + uid)
      .on("value", snapshot => {
        override = snapshot.val();
        notify();
      });

    console.log("GSHD CLOUD SYNC AKTİF");

    return true;
  }

  async function migrate() {

    const ref = db.ref(
      "gshdCloud/legacyImports/" + uid
    );

    const snapshot = await ref.once("value");

    if (snapshot.exists()) return;

    const firstLogin = Number(
      getLocal("gshd_first_login")
    );

    const memberNumber = getLocal(
      "gshd_vip_member_number"
    );

    if (
      firstLogin > 0 &&
      firstLogin <= Date.now() &&
      memberNumber
    ) {
      await ref.set({
        firstLogin,
        memberNumber,
        importedAt: firebase.database.ServerValue.TIMESTAMP
      });
    }
  }

  async function syncProfile() {

    const ref = db.ref(
      "gshdCloud/profiles/" + uid
    );

    const snapshot = await ref.once("value");

    if (snapshot.exists()) {

      const profile = snapshot.val();

      setLocal("gshd_user_name", profile.name);

      if (profile.photo) {
        setLocal("gshd_vip_photo", profile.photo);
      }

    } else {

      await saveProfile();
    }
  }

  async function saveProfile() {

    const name = (
      getLocal("gshd_user_name") || ""
    ).slice(0, 40);

    const photo =
      getLocal("gshd_vip_photo") ||
      getLocal("gshd_profile_photo") ||
      "";

    await db.ref(
      "gshdCloud/profiles/" + uid
    ).set({
      name,
      photo: photo.length <= 600000 ? photo : "",
      updatedAt: firebase.database.ServerValue.TIMESTAMP
    });
  }

  async function restoreBackups() {

    const snapshot = await db.ref(
      "gshdCloud/backups/" + uid
    ).once("value");

    const data = snapshot.val() || {};

    for (const key of allowedKeys) {

      if (typeof data[key] === "string") {

        setLocal(key, data[key]);

      } else {

        const value = getLocal(key);

        if (value !== null) {
          await save(key, value);
        }
      }
    }
  }

  async function save(key, value) {

    if (!allowedKeys.includes(key)) {
      throw new Error("Bu anahtar yedeklemeye açık değil.");
    }

    setLocal(key, value);

    await db.ref(
      "gshdCloud/backups/" + uid + "/" + key
    ).set(String(value));
  }

  function getRank() {

    const firstLogin = Number(
      member && member.firstLogin
    );

    const days = firstLogin > 0
      ? Math.max(
          0,
          Math.floor(
            (Date.now() - firstLogin) / 86400000
          )
        )
      : 0;

    const stage = Number.isInteger(override)
      ? Math.max(0, Math.min(11, override))
      : Math.min(11, Math.floor(days / 20));

    return {
      days,
      stage,
      rank: ranks[stage],
      approved: !!member
    };
  }

  function notify() {

    window.dispatchEvent(
      new CustomEvent("gshd-rank-update", {
        detail: getRank()
      })
    );
  }

  window.GSHDCloud = {
    ranks,
    save,
    saveProfile,
    getRank,
    getUID: () => uid,
    getMember: () => member
  };

  window.GSHDCloud.ready = init();

  window.GSHDCloud.ready.catch(error => {
    console.error("GSHD CLOUD HATASI:", error);
  });

})();
