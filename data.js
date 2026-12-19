/*
 * Camera data that ships with the app.
 *
 * 1. SEED_CAMERAS: points with coordinates confirmed from an official document.
 *    Add your own here to extend the built-in list:
 *      { id: 'my-1', lat: -36.8, lon: 174.7, type: 'speed', limit: 50, dir: null, name: 'Road, Suburb', src: 'Where you got it' }
 *    type is one of: speed, redlight, average.  dir is the travel direction it
 *    enforces in degrees (0 = north), or null if it covers both ways.
 *
 * 2. OFFICIAL_SITES: NZTA's published list of fixed camera sites (names only,
 *    NZTA does not publish coordinates). Used in the app's "Official list"
 *    tab so you can see what exists and what the map might be missing.
 *    Source: "Camera transfer NZ Police to NZTA site list", NZTA, 15 July 2024,
 *    plus NZTA's safety camera locations page (new NZTA sites).
 *
 * The main, live source is OpenStreetMap (highway=speed_camera), fetched on the
 * phone from the Overpass API and cached. See loadOsmCameras() in app.js.
 */
(function (root) {
  'use strict';

  const SEED_CAMERAS = [
    { id: 'oia-an0207', lat: -36.778104, lon: 174.564936, type: 'speed', limit: null, dir: null, name: 'SH16 Kumeu, west of the BP station', src: 'NZ Police OIA response IR-01-25-9761' },
    { id: 'oia-aw0217', lat: -36.775504, lon: 174.487393, type: 'speed', limit: null, dir: null, name: 'Muriwai Road, Waimauku, east of School Road', src: 'NZ Police OIA response IR-01-25-9761' }
  ];

  // [region, suburb, road, kind, status]  kind: S = spot speed, R = red light, A = average speed
  const OFFICIAL_SITES = [
    ['Northland', 'Kamo', 'Great North Road', 'S'],
    ['Northland', 'Wellsford', 'State Highway 1', 'S'],
    ['Northland', 'Dome Valley', 'State Highway 1', 'S'],
    ['Northland', 'Kaiwaka', 'State Highway 1', 'S'],
    ['Northland', 'Kawakawa', 'State Highway 1', 'S'],
    ['Auckland', 'Henderson Valley', 'Candia Road', 'S', 'Built 2024'],
    ['Auckland', 'Dairy Flat', 'Dairy Flat Highway', 'S'],
    ['Auckland', 'Redvale', 'East Coast Road', 'S'],
    ['Auckland', 'Grey Lynn', 'Great North Road', 'S'],
    ['Auckland', 'New Lynn', 'Great North Road', 'S'],
    ['Auckland', 'Totara Park', 'Murphys Road', 'S'],
    ['Auckland', 'Ardmore', 'Papakura-Clevedon Road', 'S'],
    ['Auckland', 'Pukekohe East', 'Mill Road (2 sites)', 'S'],
    ['Auckland', 'Karaka', 'Linwood Road', 'S'],
    ['Auckland', 'Kingseat', 'McKenzie Road', 'S'],
    ['Auckland', 'Patumahoe', 'Ostrich Road', 'S'],
    ['Auckland', 'Glenbrook', 'Glenbrook-Waiuku Road', 'S'],
    ['Auckland', 'Waiuku', 'Waiuku Road (2 sites)', 'S'],
    ['Auckland', 'Kumeu', 'Old North Road', 'S'],
    ['Auckland', 'Albany Heights', 'State Highway 17', 'S'],
    ['Auckland', 'Coatesville', 'Coatesville-Riverhead Highway', 'S'],
    ['Auckland', 'Otahuhu', 'Great South Road', 'S'],
    ['Auckland', 'Kingseat', 'Glenbrook Road', 'S'],
    ['Auckland', 'Karioitahi', 'Awhitu Road', 'S'],
    ['Auckland', 'Parnell', 'Tamaki Drive', 'S'],
    ['Auckland', 'Orakei', 'Ngapipi Road', 'S'],
    ['Auckland', 'Wattle Downs', 'Mahia Road', 'S'],
    ['Auckland', 'Mangere', 'Massey Road', 'S'],
    ['Auckland', 'Hillsborough', 'Hillsborough Road', 'S'],
    ['Auckland', 'Glen Eden', 'West Coast Road', 'S'],
    ['Auckland', 'Henderson', 'Great North Road', 'S'],
    ['Auckland', 'New Lynn', 'Rata Street', 'S'],
    ['Auckland', 'New Windsor', 'Waterview Tunnel (6 cameras)', 'S'],
    ['Auckland', 'Waitakere', 'Waitakere Road', 'S'],
    ['Auckland', 'Warkworth', 'Matakana Road', 'A', 'Being built'],
    ['Auckland', 'Redvale', 'East Coast Road', 'A', 'Being built'],
    ['Auckland', 'Dairy Flat', 'Kahikatea Flat Road', 'A', 'Being built'],
    ['Auckland', 'Karaka/Kingseat', 'Glenbrook Road East', 'A', 'Being built'],
    ['Auckland', 'Glenbrook', 'Glenbrook Road West', 'A', 'Being built'],
    ['Auckland', 'Whitford', 'Whitford Road', 'A', 'Being built'],
    ['Auckland', 'Golflands', 'Ti Rakau Drive / Te Irirangi Drive', 'R'],
    ['Auckland', 'Manukau City', 'Lambie Drive / Manukau Station Road', 'R'],
    ['Auckland', 'Takapuna', 'Esmonde Road / Fred Thomas Drive', 'R'],
    ['Auckland', 'Windsor Park', 'East Coast Road / Constellation Drive', 'R'],
    ['Auckland', 'Glenfield', 'Glenfield Road / Kaipatiki Road', 'R'],
    ['Auckland', 'Bayview', 'Manuka Road / Easton Park Parade', 'R'],
    ['Auckland', 'Albany', 'Albany Highway / Oteha Valley Road', 'R'],
    ['Auckland', 'Mairangi Bay', 'East Coast Road / Sunrise Avenue', 'R'],
    ['Auckland', 'Albany', 'Bush Road / Mercari Way', 'R'],
    ['Auckland', 'Red Beach', 'Hibiscus Coast Highway / Millwater Parkway', 'R'],
    ['Auckland', 'Henderson', 'Lincoln Road / Te Pai Place', 'R'],
    ['Auckland', 'Henderson', 'Great North Road / Lincoln Road', 'R'],
    ['Auckland', 'Avondale', 'New North Road / Blockhouse Bay Road', 'R'],
    ['Auckland', 'Avondale', 'Great North Road / Blockhouse Bay Road', 'R'],
    ['Auckland', 'Sandringham', 'Balmoral Road / Sandringham Road', 'R'],
    ['Auckland', 'Te Atatu South', 'Te Atatu Road / McLeod Road', 'R'],
    ['Auckland', 'Grey Lynn', 'Ponsonby Road / Karangahape Road', 'R'],
    ['Auckland', 'Auckland CBD', 'Union Street / Nelson Street', 'R'],
    ['Auckland', 'Auckland CBD', 'Hobson Street / Cook Street', 'R'],
    ['Auckland', 'Auckland', 'Newton Road / Symonds Street', 'R'],
    ['Auckland', 'Ellerslie', 'Main Highway / Great South Road', 'R'],
    ['Auckland', 'Remuera', 'Green Lane East / Ascot Avenue', 'R'],
    ['Auckland', 'East Tamaki', 'Te Irirangi Drive / Smales Road', 'R'],
    ['Auckland', 'Golflands', 'Botany Road / Ti Rakau Drive', 'R'],
    ['Auckland', 'Bucklands Beach', 'Pakuranga Road / Aviemore Drive', 'R'],
    ['Auckland', 'Half Moon Bay', 'Pakuranga Road / Pigeon Mountain Road', 'R'],
    ['Auckland', 'Onehunga', 'Neilson Street / Selwyn Street', 'R'],
    ['Auckland', 'Pakuranga', 'Pakuranga Highway / Reeves Road', 'R'],
    ['Auckland', 'Papatoetoe', 'Cavendish Drive / Lambie Drive', 'R'],
    ['Auckland', 'Manukau City', 'Redoubt Road / Great South Road', 'R'],
    ['Auckland', 'Manukau City', 'Wiri Station Road / Lambie Drive', 'R'],
    ['Auckland', 'Flat Bush', 'Te Irirangi Drive / Accent Drive (2)', 'R'],
    ['Auckland', 'Mangere East', 'Buckland Road / Massey Road', 'R'],
    ['Auckland', 'Flat Bush', 'Ormiston Road / Murphys Road', 'R'],
    ['Auckland', 'Papatoetoe', 'Princes Street / Church Street', 'R'],
    ['Auckland', 'Papatoetoe', 'Great South Road / East Tamaki Road', 'R'],
    ['Auckland', 'Manukau City', 'Great South Road / Cavendish Drive (2)', 'R'],
    ['Auckland', 'Manukau City', 'Great South Road / Reagan Road', 'R'],
    ['Auckland', 'Papatoetoe', 'East Tamaki Road / Huia Road', 'R'],
    ['Auckland', 'Otara', 'East Tamaki Road / Bairds Road', 'R'],
    ['Auckland', 'Otara', 'East Tamaki Road / Otara Road', 'R'],
    ['Waikato', 'Maramarua', 'State Highway 2', 'S'],
    ['Waikato', 'Mangatawhiri', 'Pokeno to Mangatawhiri', 'A', 'Being built'],
    ['Waikato', 'Waikino', 'State Highway 2', 'S'],
    ['Waikato', 'Te Poi', 'State Highway 29', 'S'],
    ['Waikato', 'Waihi', 'State Highway 2', 'S'],
    ['Waikato', 'Raglan', 'Main Road', 'S'],
    ['Waikato', 'Otorohanga', 'Otorohanga Road', 'S'],
    ['Waikato', 'Cambridge', 'Cambridge Road', 'S'],
    ['Bay of Plenty', 'Pukehina', 'State Highway 2', 'S'],
    ['Taranaki', 'Mokoia', 'State Highway 3', 'S'],
    ['Manawatu-Whanganui', 'Tiakitahuna', 'State Highway 56', 'S'],
    ['Wellington', 'Ngauranga', 'State Highway 1', 'S'],
    ['Wellington', 'Thorndon', 'State Highway 1', 'S'],
    ['Wellington', 'Lower Hutt', 'Wainui Road', 'S'],
    ['Wellington', 'Wainuiomata', 'Wainuiomata Road', 'S'],
    ['Wellington', 'Korokoro', 'Hutt Road', 'S'],
    ['Wellington', 'Aotea', 'Whitford Brown Avenue', 'S'],
    ['Wellington', 'Te Aro', 'Karo Drive', 'R'],
    ['Canterbury', 'Temuka', 'State Highway 1', 'S'],
    ['Canterbury', 'Springston', 'Leeston Road', 'S'],
    ['Canterbury', 'Sydenham', 'Moorhouse Avenue / Manchester Street', 'R'],
    ['Canterbury', 'Sydenham', 'Moorhouse Avenue / Gasson Street', 'R'],
    ['Otago', 'Dunedin', 'Dunedin Southern Motorway', 'S'],
    ['Otago', 'South Dunedin', 'King Edward Street', 'S'],
    ['Otago', 'Dunedin Central', 'MacLaggan Street', 'S'],
    ['Otago', 'Oamaru', 'Severn Street', 'S'],
    ['Southland', 'Invercargill', 'Otatara Road', 'S']
  ];

  root.CAMERA_DATA = { SEED_CAMERAS, OFFICIAL_SITES, OFFICIAL_AS_OF: '15 July 2024 (NZTA), plus later NZTA additions' };
})(self);
