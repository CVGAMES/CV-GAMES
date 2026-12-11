(function () {
  'use strict';
  window.CV_STARFALL_SUPABASE = Object.freeze({
    ...(window.CV_GAMES_SUPABASE || {}),
    allowedNicknames:[],
    settingsNicknames:[],
    displayNicknames:Object.freeze({}),
    rosterNicknames:[]
  });
}());
