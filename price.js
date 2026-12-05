// Shows Google Play's listed price for the visitor's country. The static page already
// reads US$14.99, so if anything here fails the page stays correct (the homepage hero line too).
// Prices come only from data/prices.json (exported from the Play Developer API); nothing is converted.
(function () {
  "use strict";

  var STORE_KEY = "fftv-price-country";

  // Time zone -> region. Covers the largest markets; anything else falls through to the language guess.
  var ZONES = {
    "Africa/Johannesburg": "ZA", "Africa/Windhoek": "NA", "Africa/Gaborone": "BW", "Africa/Harare": "ZW",
    "Africa/Maputo": "MZ", "Africa/Lusaka": "ZM", "Africa/Maseru": "LS", "Africa/Mbabane": "SZ",
    "Africa/Lagos": "NG", "Africa/Nairobi": "KE", "Africa/Accra": "GH", "Africa/Cairo": "EG",
    "Africa/Casablanca": "MA", "Africa/Kampala": "UG", "Africa/Dar_es_Salaam": "TZ",
    "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Phoenix": "US",
    "America/Los_Angeles": "US", "America/Anchorage": "US", "Pacific/Honolulu": "US",
    "America/Detroit": "US", "America/Indiana/Indianapolis": "US", "America/Boise": "US",
    "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA",
    "America/Halifax": "CA", "America/St_Johns": "CA", "America/Regina": "CA",
    "America/Mexico_City": "MX", "America/Monterrey": "MX", "America/Tijuana": "MX", "America/Cancun": "MX",
    "America/Sao_Paulo": "BR", "America/Manaus": "BR", "America/Fortaleza": "BR", "America/Recife": "BR",
    "America/Bahia": "BR", "America/Belem": "BR",
    "America/Argentina/Buenos_Aires": "AR", "America/Buenos_Aires": "AR", "America/Bogota": "CO",
    "America/Santiago": "CL", "America/Lima": "PE",
    "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Berlin": "DE", "Europe/Paris": "FR",
    "Europe/Madrid": "ES", "Europe/Rome": "IT", "Europe/Amsterdam": "NL", "Europe/Brussels": "BE",
    "Europe/Zurich": "CH", "Europe/Vienna": "AT", "Europe/Stockholm": "SE", "Europe/Oslo": "NO",
    "Europe/Copenhagen": "DK", "Europe/Helsinki": "FI", "Europe/Warsaw": "PL", "Europe/Prague": "CZ",
    "Europe/Lisbon": "PT", "Europe/Athens": "GR", "Europe/Bucharest": "RO", "Europe/Budapest": "HU",
    "Europe/Istanbul": "TR", "Europe/Moscow": "RU", "Europe/Kiev": "UA", "Europe/Kyiv": "UA",
    "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Karachi": "PK", "Asia/Dhaka": "BD",
    "Asia/Jakarta": "ID", "Asia/Manila": "PH", "Asia/Ho_Chi_Minh": "VN", "Asia/Saigon": "VN",
    "Asia/Bangkok": "TH", "Asia/Kuala_Lumpur": "MY", "Asia/Singapore": "SG", "Asia/Tokyo": "JP",
    "Asia/Seoul": "KR", "Asia/Shanghai": "CN", "Asia/Hong_Kong": "HK", "Asia/Taipei": "TW",
    "Asia/Dubai": "AE", "Asia/Riyadh": "SA", "Asia/Jerusalem": "IL", "Asia/Tel_Aviv": "IL",
    "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Australia/Brisbane": "AU",
    "Australia/Perth": "AU", "Australia/Adelaide": "AU", "Australia/Hobart": "AU", "Australia/Darwin": "AU",
    "Pacific/Auckland": "NZ"
  };

  // Launch ladder (#153): a time-limited discount for the first 200 subscribers per tier.
  // Fetched only after prices.json resolves; any failure, timeout, or open:false leaves
  // this block hidden and the rest of the page exactly as it is without it.
  var LADDER_URL = "https://europe-west1-familyfiltertv.cloudfunctions.net/launchLadderState";
  var LADDER_TIMEOUT_MS = 4000;

  var box = document.getElementById("price-country");
  var input = document.getElementById("price-country-input");
  var annual = document.getElementById("price-annual");
  var devices = document.getElementById("price-devices");
  var noteCountry = document.getElementById("price-note-country");
  var launchBox = document.getElementById("price-launch");
  var launchPct = document.getElementById("price-launch-pct");
  var launchSeats = document.getElementById("price-launch-seats");
  var launchPrice = document.getElementById("price-launch-price");
  var launchNext = document.getElementById("price-launch-next");
  var launchEnd = document.getElementById("price-launch-end");
  // The homepage hero shows a server-rendered price line (#109); this swaps the numbers and,
  // once the launch offer is over, swaps the launch lines for the plain one.
  var heroFull = document.querySelectorAll("[data-hero-full]");
  var heroFirst = document.querySelectorAll("[data-hero-first]");
  var heroAmt = heroFull.length ? heroFull : null;
  var launchOnly = document.querySelectorAll("[data-launch-only]");
  var launchOff = document.querySelectorAll("[data-launch-off]");
  var LAUNCH_END = "2026-12-31T21:59:00Z";
  function setLaunch(on) {
    for (var i = 0; i < launchOnly.length; i++) launchOnly[i].hidden = !on;
    for (var j = 0; j < launchOff.length; j++) launchOff[j].hidden = on;
  }
  // Date check first and independent of everything else: no JS means the page still says
  // what is true before 31 Dec, and this makes it fall back to the plain line after.
  if (launchOnly.length && Date.now() >= new Date(LAUNCH_END).getTime()) setLaunch(false);
  var pricePage = !!(box && input && annual && devices);
  if ((!pricePage && !heroAmt) || !window.fetch || !window.Intl) return;
  var launchReady = !!(launchBox && launchPct && launchSeats && launchPrice && launchNext && launchEnd);

  var names;
  try { names = new Intl.DisplayNames(["en"], { type: "region" }); } catch (e) { names = null; }
  function countryName(code) {
    try { return (names && names.of(code)) || code; } catch (e) { return code; }
  }

  function money(price, region) {
    var whole = Math.round(price.amount) === price.amount;
    var opts = { style: "currency", currency: price.currency };
    if (whole) { opts.minimumFractionDigits = 0; opts.maximumFractionDigits = 0; }
    try {
      return new Intl.NumberFormat("en-" + region, opts).format(price.amount);
    } catch (e) {
      try { return new Intl.NumberFormat("en", opts).format(price.amount); }
      catch (e2) { return price.currency + " " + price.amount; }
    }
  }

  // Local fixture for testing the ladder without touching the (not-yet-live) endpoint:
  // ?ladderFixture=1 -> data/ladder-fixture.json (open); ?ladderFixture=closed ->
  // data/ladder-fixture-closed.json; any other value -> data/ladder-fixture-<value>.json.
  function ladderFixtureUrl() {
    var m = /[?&]ladderFixture=([^&]*)/.exec(window.location.search);
    if (!m) return null;
    var v = decodeURIComponent(m[1] || "");
    return (!v || v === "1") ? "data/ladder-fixture.json" : "data/ladder-fixture-" + v + ".json";
  }

  function fetchWithTimeout(url, ms) {
    if (!window.AbortController) return fetch(url, { cache: "no-cache" });
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, ms);
    function done(v) { clearTimeout(timer); return v; }
    return fetch(url, { cache: "no-cache", signal: ctrl.signal }).then(
      function (r) { return done(r); },
      function (e) { done(); throw e; }
    );
  }

  function round2(n) { return Math.round(n * 100) / 100; }

  // Honest urgency: a countdown to the launch offer's real end date (never a fake timer).
  function timeLeft(iso) {
    var ms = new Date(iso).getTime() - Date.now();
    if (!(ms > 0)) return "";
    var mins = Math.floor(ms / 60000), days = Math.floor(mins / 1440), hrs = Math.floor((mins % 1440) / 60);
    if (days >= 2) return days + " days left";
    if (days === 1) return "1 day " + hrs + " hours left";
    return hrs + " hours " + (mins % 60) + " minutes left";
  }

  function ladderEndDate(iso) {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Johannesburg"
      }).format(new Date(iso));
    } catch (e) { return ""; }
  }

  // Rest of the ladder, derived from tiers/tier/seatsPerTier rather than hardcoded — e.g.
  // "Next 200: 40% off. Then 30%, 20%, 10%, and full price after that." Once the current tier
  // is the last one in the list, there is nothing left to step down to.
  function ladderNextText(state, ladder) {
    var tiers = state && state.tiers;
    var seatsPerTier = state && state.seatsPerTier;
    if (!tiers || !tiers.length || !ladder || !(ladder.tier > 0) || !(seatsPerTier > 0)) return "";
    var currentIdx = ladder.tier - 1;
    if (currentIdx >= tiers.length - 1) {
      return "After these " + seatsPerTier + " seats it's full price.";
    }
    var nextIdx = currentIdx + 1;
    var remaining = tiers.slice(nextIdx + 1);
    var tail = remaining.length
      ? "Then " + remaining.map(function (p) { return p + "%"; }).join(", ") + ", and full price after that."
      : "Then full price after that.";
    return "Next " + seatsPerTier + ": " + tiers[nextIdx] + "% off. " + tail;
  }

  function storedChoice() {
    try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; }
  }
  function storeChoice(code) {
    try { localStorage.setItem(STORE_KEY, code); } catch (e) { /* private mode: ignore */ }
  }

  function guess(regions) {
    var saved = storedChoice();
    if (saved && regions[saved]) return saved;
    try {
      var zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (zone && regions[ZONES[zone]]) return ZONES[zone];
    } catch (e) { /* no time zone */ }
    var langs = navigator.languages || (navigator.language ? [navigator.language] : []);
    for (var i = 0; i < langs.length; i++) {
      var m = /[-_]([A-Za-z]{2})(?:$|[-_])/.exec(langs[i]);
      if (m && regions[m[1].toUpperCase()]) return m[1].toUpperCase();
    }
    return "US";
  }

  fetch("data/prices.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      var regions = data && data.regions;
      if (!regions || !regions.US) return;

      if (heroAmt) {
        var hc = guess(regions), hp = regions[hc].annual;
        var heroText = function (price) { return price.currency === "USD" ? "US$" + price.amount.toFixed(2) : money(price, hc); };
        var half = { amount: round2(hp.amount / 2), currency: hp.currency };
        for (var h = 0; h < heroFull.length; h++) heroFull[h].textContent = heroText(hp);
        for (var f = 0; f < heroFirst.length; f++) heroFirst[f].textContent = heroText(half);
        // Only claim 50% while the live ladder is open and at its 50% tier for this region;
        // if the endpoint is unreachable the date check above is all there is.
        if (launchOnly.length && Date.now() < new Date(LAUNCH_END).getTime()) {
          fetchWithTimeout(ladderFixtureUrl() || LADDER_URL, LADDER_TIMEOUT_MS)
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(function (st) {
              var l = st && st.ladders && st.ladders[hc === "ZA" ? "ZA" : "WORLD"];
              if (!st || st.open !== true || !l || l.percentOff !== 50) setLaunch(false);
            })
            .catch(function () { /* keep the date-checked default */ });
        }
      }
      if (!pricePage) return;

      var entries = Object.keys(regions).map(function (code) {
        return { code: code, name: countryName(code) };
      }).sort(function (a, b) { return a.name.localeCompare(b.name, "en"); });

      // A real <select>: a text box with a datalist only suggested names matching what was
      // already typed, so with "South Africa" filled in it looked impossible to change.
      entries.forEach(function (e) {
        var opt = document.createElement("option");
        opt.value = e.code;
        opt.textContent = e.name;
        input.appendChild(opt);
      });

      var selectedCode = null;
      var ladderState = null; // set once launchLadderState succeeds and open:true; else stays null

      function renderLadder() {
        if (!launchReady) return;
        var ladder = ladderState && selectedCode && regions[selectedCode] &&
          ladderState.ladders && ladderState.ladders[selectedCode === "ZA" ? "ZA" : "WORLD"];
        if (!ladderState || ladderState.open !== true || !ladder || !(ladder.percentOff > 0)) {
          launchBox.hidden = true;
          return;
        }
        var isZA = selectedCode === "ZA";
        var annualPrice = regions[selectedCode].annual;
        var firstYearAmount = round2(annualPrice.amount * (1 - ladder.percentOff / 100));
        var firstYearText = money({ amount: firstYearAmount, currency: annualPrice.currency }, selectedCode);
        if (!isZA) firstYearText = "about " + firstYearText;
        var renewalText = money(annualPrice, selectedCode);

        launchPct.textContent = ladder.percentOff + "%";
        launchSeats.textContent = ladder.seatsLeftInTier + " of " + ladderState.seatsPerTier +
          " seats left at this price " + (isZA ? "in South Africa" : "for the rest of the world") + ".";
        launchPrice.textContent = firstYearText + " for your first year, then " + renewalText +
          " a year. 14-day free trial first.";
        var nextText = ladderNextText(ladderState, ladder);
        launchNext.textContent = nextText;
        launchNext.hidden = !nextText;
        var left = timeLeft(ladderState.endsAt);
        launchEnd.textContent = "Ends " + ladderEndDate(ladderState.endsAt) + (left ? ": " + left + "." : ".");
        launchBox.hidden = false;
      }

      function show(code) {
        var p = regions[code];
        input.value = code;
        annual.textContent = money(p.annual, code);
        devices.textContent = "A 4th, 5th or 6th device adds " + money(p.device4, code) + ", " +
          money(p.device5, code) + " or " + money(p.device6, code) + " a year.";
        if (noteCountry) noteCountry.textContent = " for the selected country";
        selectedCode = code;
        renderLadder();
      }

      var current = guess(regions);
      show(current);
      box.hidden = false;

      if (launchReady) {
        fetchWithTimeout(ladderFixtureUrl() || LADDER_URL, LADDER_TIMEOUT_MS)
          .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
          .then(function (data) { ladderState = data; renderLadder(); setInterval(renderLadder, 60000); })
          .catch(function () { ladderState = null; renderLadder(); });
      }

      input.addEventListener("change", function () {
        if (regions[input.value]) { show(input.value); storeChoice(input.value); }
      });
    })
    .catch(function () { /* keep the static US price */ });
})();
