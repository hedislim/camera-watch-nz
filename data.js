/*
 * Extra cameras that ship with the app, on top of NZTA's official list in cameras.js.
 * Add a camera here to extend the built-in list:
 *   { id: 'extra-1', lat: -37.79, lon: 175.28, type: 'speed', limit: 50, dir: null, name: 'Road, Suburb', region: 'Waikato', src: 'Where you got it' }
 * type is one of: speed, redlight, average.  dir is the travel direction it
 * enforces in degrees (0 = north), or null if it covers both ways.
 */
(function (root) {
  'use strict';
  root.CAMERA_DATA = { SEED_CAMERAS: [] };
})(typeof self !== 'undefined' ? self : this);
