/*
 * Official NZ fixed safety camera list, embedded so the app works with no download.
 * Source: NZ Transport Agency Waka Kotahi, "Fixed safety camera locations",
 * nzta.govt.nz, last updated 1 October 2026 (copied 19 December 2026).
 *
 * One camera per line:  region | suburb | location | type | latitude | longitude | zone
 * zone links the cameras at each end of an average-speed section.
 * type: Spot speed, Red light, Average speed.
 * To add or fix a camera, edit a line here (or use "Mark a camera" in the app,
 * which saves on your phone only). Average-speed cameras come in pairs
 * (Camera A / Camera B) at each end of a zone.
 */
(function (root) {
  'use strict';
  const AS_OF = '1 October 2026';
  const RAW = `
Northland|Kaiwaka|State Highway 1|Spot speed|-36.178429|174.44949
Northland|Kamo|State Highway 1|Spot speed|-35.650547|174.295622
Northland|Kawakawa|State Highway 1|Spot speed|-35.373223|174.049951
Northland|Kaitaia|Kaitaia-Awaroa Road - Camera A|Average speed|-35.129501|173.250187|kaitaia
Northland|Kaitaia|Kaitaia-Awaroa Road - Camera B|Average speed|-35.154689|173.230596|kaitaia
Northland|Kaitaia|Kaitaia-Awaroa Road - Camera C|Average speed|-35.160909|173.211435|kaitaia
Northland|Kaitaia|Kaitaia-Awaroa Road - Camera D|Average speed|-35.17171|173.158983|kaitaia
Auckland|Albany|Dairy Flat Highway and Oteha Valley Road|Red light|-36.726608|174.69771
Auckland|Albany|Albany Expressway and Mercari Way|Red light|-36.733279|174.707517
Auckland|Ardmore|Papakura-Clevedon Road|Spot speed|-37.042450|174.978749
Auckland|Auckland CBD|Newton Road and Symonds Street|Red light|-36.863567|174.760372
Auckland|Auckland CBD|Union Street and Nelson Street|Red light|-36.854033|174.757917
Auckland|Auckland CBD|Hobson Street and Cook Street|Red light|-36.85127|174.760078
Auckland|Avondale|New North Road and Blockhouse Bay Road|Red light|-36.896632|174.701437
Auckland|Bombay|Mill Road|Spot speed|-37.194201|174.975693
Auckland|Bucklands Beach|Pakuranga Road and Aviemore Drive|Red light|-36.897582|174.905981
Auckland|Coatesville|Coatesville Riverhead Highway|Spot speed|-36.737975|174.62161
Auckland|Dairy Flat|Dairy Flat Highway|Spot speed|-36.630709|174.655410
Auckland|Dairy Flat|Pine Valley Road - Camera A|Average speed|-36.632912|174.617412|pinevalley
Auckland|Dairy Flat|Pine Valley Road - Camera B|Average speed|-36.625879|174.648335|pinevalley
Auckland|Dairy Flat/Waitoki|Kahikatea Flat Road - Camera A|Average speed|-36.640388|174.563899|kahikatea
Auckland|Dairy Flat/Waitoki|Kahikatea Flat Road - Camera B|Average speed|-36.643479|174.631107|kahikatea
Auckland|Dome Valley|State Highway 1|Spot speed|-36.351715|174.595823
Auckland|East Tamaki|Te Irirangi Drive and Smales Road|Red light|-36.941756|174.908678
Auckland|Ellerslie|Main Highway and Great South Road|Red light|-36.894302|174.79942
Auckland|Flat Bush|Te Irirangi Drive and Accent Drive NB|Red light|-36.95459|174.904907
Auckland|Glen Eden|West Coast Road|Spot speed|-36.909197|174.636851
Auckland|Glenbrook|Glenbrook-Waiuku Road|Spot speed|-37.225973|174.749171
Auckland|Glenbrook|Glenbrook Road West - Camera A|Average speed|-37.1748873|174.7890976|glenbrookw
Auckland|Glenbrook|Glenbrook Road West - Camera B|Average speed|-37.188864|174.766417|glenbrookw
Auckland|Glenfield|Glenfield Road and Kaipatiki Road|Red light|-36.782463|174.720762
Auckland|Golflands|Ti Rakau Drive and Te Irirangi Drive|Red light|-36.92879|174.91201
Auckland|Golflands|Botany Road and Ti Rakau Drive|Red light|-36.928403|174.912799
Auckland|Grey Lynn|Great North Road|Spot speed|-36.867017|174.739946
Auckland|Grey Lynn|Ponsonby Road and Karangahape Road|Red light|-36.859408|174.752392
Auckland|Half Moon Bay|Pakuranga Road and Pigeon Mountain Road|Red light|-36.899183|174.90189
Auckland|Henderson|Great North Road|Spot speed|-36.879898|174.636452
Auckland|Henderson|Lincoln Road and Pomaria Road|Red light|-36.86235|174.629207
Auckland|Henderson Valley|Candia Road|Spot speed|-36.890585|174.594277
Auckland|Hillsborough|Hillsborough Road|Spot speed|-36.923741|174.752784
Auckland|Karaka/Kingseat|Glenbrook Road East - Camera A|Average speed|-37.166933|174.810206|glenbrooke
Auckland|Karaka/Kingseat|Glenbrook Road East - Camera B|Average speed|-37.143163|174.875309|glenbrooke
Auckland|Karaka|Linwood Road|Spot speed|-37.106792|174.852024
Auckland|Karioitahi|Awhitu Road|Spot speed|-37.229079|174.701605
Auckland|Kingseat|McKenzie Road|Spot speed|-37.137479|174.787539
Auckland|Kumeu|Old North Road|Spot speed|-36.777229|174.577123
Auckland|Lucas Heights|Dairy Flat Highway|Spot speed|-36.717224|174.677066
Auckland|Mangere|Massey Road|Spot speed|-36.977466|174.803271
Auckland|Mangere East|Buckland Road and Massey Road|Red light|-36.96834|174.822548
Auckland|Manukau City|Lambie Drive and Manukau Station Road|Red light|-36.994796|174.874225
Auckland|Manukau City|Wiri Station Road and Lambie Drive|Red light|-36.997461|174.876164
Auckland|Manukau City|Great South Road and Cavendish Drive|Red light|-36.98732|174.881609
Auckland|Manukau City|Great South Road and Te Irirangi Drive|Red light|-36.9864|174.881137
Auckland|Manukau City|Great South Road and Reagan Road|Red light|-36.981192|174.877436
Auckland|New Lynn|Great North Road|Spot speed|-36.909355|174.667928
Auckland|New Lynn|Rata Street|Spot speed|-36.905635|174.679308
Auckland|New Windsor|Waterview Tunnel (S000060)|Spot speed|-36.884067|174.702845
Auckland|New Windsor|Waterview Tunnel (S000061)|Spot speed|-36.884064|174.702864
Auckland|New Windsor|Waterview Tunnel (S000062)|Spot speed|-36.884061|174.702905
Auckland|New Windsor|Waterview Tunnel (S000063)|Spot speed|-36.88129|174.702715
Auckland|New Windsor|Waterview Tunnel (S000064)|Spot speed|-36.881292|174.702692
Auckland|New Windsor|Waterview Tunnel (S000065)|Spot speed|-36.881293|174.702651
Auckland|Orakei|Ngapipi Road|Spot speed|-36.856564|174.810317
Auckland|Otahuhu|Great South Road|Spot speed|-36.954398|174.848658
Auckland|Otara|East Tamaki Road and Bairds Road|Red light|-36.962319|174.874408
Auckland|Otara|East Tamaki Road and Otara Road|Red light|-36.962802|174.870127
Auckland|Papatoetoe|Cavendish Drive and Lambie Drive|Red light|-36.98931|174.874047
Auckland|Papatoetoe|Princes Street and Church Street|Red light|-36.940175|174.846025
Auckland|Papatoetoe|Great South Road and East Tamaki Road|Red light|-36.968302|174.85959
Auckland|Parnell|Tamaki Drive|Spot speed|-36.847725|174.788837
Auckland|Patumahoe|Ostrich Road|Spot speed|-37.155965|174.858779
Auckland|Red Beach|Hibiscus Coast Highway and Millwater Parkway|Red light|-36.613|174.684843
Auckland|Redvale|East Coast Road - Camera A|Average speed|-36.675162|174.686483|redvale
Auckland|Redvale|East Coast Road - Camera B|Average speed|-36.69386|174.707431|redvale
Auckland|Remuera|Green Lane East and Ascot Avenue|Red light|-36.886705|174.800701
Auckland|Sandringham|Balmoral Road and Sandringham Road|Red light|-36.885416|174.738868
Auckland|Shamrock Park/Whitford|Whitford Road - Camera A|Average speed|-36.922501|174.933412|whitford
Auckland|Shamrock Park/Whitford|Whitford Road - Camera B|Average speed|-36.94507|174.959009|whitford
Auckland|Takapuna|Esmonde Road and Fred Thomas Drive|Red light|-36.796787|174.765623
Auckland|Te Atatu South|Te Atatu Road and McLeod Road|Red light|-36.876589|174.646708
Auckland|Totara Park|Murphys Road|Spot speed|-36.986409|174.919524
Auckland|Totara Park|Mill Road|Spot speed|-36.999782|174.925266
Auckland|Waitakere|Waitakere Road|Spot speed|-36.844857|174.545163
Auckland|Waiuku|Waiuku Road (S000004)|Spot speed|-37.250099|174.7613433
Auckland|Waiuku|Waiuku Road (S000074)|Spot speed|-37.217674|174.789431
Auckland|Warkworth|Matakana Road - Camera A|Average speed|-36.381443|174.662872|matakana
Auckland|Warkworth|Matakana Road - Camera B|Average speed|-36.367498|174.707304|matakana
Auckland|Wattle Downs|Mahia Road|Spot speed|-37.038829|174.886099
Auckland|Wellsford|State Highway 1|Spot speed|-36.316471|174.538782
Auckland|Windsor Park|East Coast Road and Constellation Drive|Red light|-36.74437|174.73952
Waikato|Cambridge|Cambridge Road|Spot speed|-37.932033|175.429783
Waikato|Maramarua|State Highway 2|Spot speed|-37.246016|175.202307
Waikato|Otorohanga|Otorohanga Road|Spot speed|-38.161434|175.267588
Waikato|Pokeno/Mangatawhiri|State Highway 2 - Camera A|Average speed|-37.21677|175.095081|mangatawhiri
Waikato|Pokeno/Mangatawhiri|State Highway 2 - Camera B|Average speed|-37.226918|175.025847|mangatawhiri
Waikato|Raglan|State Highway 23|Spot speed|-37.834477|174.92249
Waikato|Te Poi|State Highway 29|Spot speed|-37.882904|175.902772
Waikato|Waihi|State Highway 2|Spot speed|-37.401722|175.816673
Waikato|Waikino|State Highway 2|Spot speed|-37.411936|175.778087
Waikato|Hamilton/Morrinsville|State Highway 26 - Camera A|Average speed|-37.672631|175.480692|sh26
Waikato|Hamilton/Morrinsville|State Highway 26 - Camera B|Average speed|-37.77981|175.397190|sh26
Bay of Plenty|Tumunui|State Highway 5 - Camera A|Average speed|-38.180551|176.250324|tumunui
Bay of Plenty|Tumunui|State Highway 5 - Camera B|Average speed|-38.303871|176.368983|tumunui
Bay of Plenty|Matata|State Highway 2 - Camera A|Average speed|-37.8349|176.59801|matata
Bay of Plenty|Matata|State Highway 2 - Camera B|Average speed|-37.878729|176.728236|matata
Taranaki|Mokoia|State Highway 3|Spot speed|-39.629086|174.373697
Hawke's Bay|Te Hauke-Pakipaki|State Highway 2 - Camera A|Average speed|-39.699905|176.793392|tehauke
Hawke's Bay|Te Hauke-Pakipaki|State Highway 2 - Camera B|Average speed|-39.775988|176.686759|tehauke
Manawatu-Whanganui|Tiakitahuna|State Highway 56|Spot speed|-40.405355|175.494354
Manawatu-Whanganui|Foxton|State Highway 1, Foxton - Camera A|Average speed|-40.451161|175.294677|sansonfoxton
Manawatu-Whanganui|Sanson|State Highway 1, Sanson - Camera B|Average speed|-40.226514|175.418087|sansonfoxton
Manawatu-Whanganui|Hunterville-Bulls|State Highway 1 - Camera A|Average speed|-39.954667|175.562143|huntervillebulls
Manawatu-Whanganui|Hunterville-Bulls|State Highway 1 - Camera B|Average speed|-40.168319|175.391351|huntervillebulls
Wellington|Aotea|Whitford Brown Avenue|Spot speed|-41.122463|174.858308
Wellington|Gracefield|Wainuiomata Road|Spot speed|-41.243898|174.92317
Wellington|Korokoro|State Highway 2 (Hutt Road)|Spot speed|-41.22535|174.853939
Wellington|Lower Hutt|Wainui Road|Spot speed|-41.227978|174.916309
Wellington|Ngauranga|State Highway 1|Spot speed|-41.234247|174.807244
Wellington|Te Aro|State Highway 1 (Karo Drive)|Red light|-41.296281|174.772107
Wellington|Thorndon|State Highway 1|Spot speed|-41.272157|174.777341
Wellington|Upper Hutt|Brown Owl - Camera A|Average speed|-41.106774|175.098155|brownowl
Wellington|Upper Hutt|Te Marua - Camera B|Average speed|-41.090347|175.138533|brownowl
Canterbury|Springston|Leeston Road|Spot speed|-43.660227|172.419931
Canterbury|Sydenham|Moorhouse Avenue and Madras Street|Red light|-43.539746|172.642046
Canterbury|Sydenham|Moorhouse Avenue and Manchester Street|Red light|-43.539749|172.639199
Canterbury|Temuka|State Highway 1|Spot speed|-44.258444|171.273039
Canterbury|Tekapo|Tekapo to Simon's Pass - Camera A|Average speed|-44.000889|170.440915|tekapo
Canterbury|Tekapo|Tekapo to Simon's Pass - Camera B|Average speed|-44.183830|170.310145|tekapo
Canterbury|Twizel|State Highway 8 to Twizel - Camera C|Average speed|-44.193220|170.121497|twizel
Canterbury|Twizel|State Highway 8 to Twizel - Camera D|Average speed|-44.238032|170.116498|twizel
Otago|Dunedin|Dunedin Southern Motorway|Spot speed|-45.902138|170.448715
Otago|Dunedin Central|MacLaggan Street|Spot speed|-45.877703|170.498166
Otago|South Dunedin|King Edward Street|Spot speed|-45.89058|170.496126
Otago|Dunedin|SH1 Allanton to Waihola - Camera A|Average speed|-45.922477|170.257433|allanton
Otago|Dunedin|SH1 Allanton to Waihola - Camera B|Average speed|-46.021019|170.098328|allanton
Otago|Oamaru|Wansbeck Street|Spot speed|-45.102103|170.952438
Southland|Otatara|Otatara Road|Spot speed|-46.402449|168.298669
Southland|Kingston|SH6 Kingston - Camera A|Average speed|-45.618861|168.461618|kingston
Southland|Kingston|SH6 Kingston - Camera B|Average speed|-45.339452|168.722622|kingston
`;
  const TYPES = { 'Spot speed': 'speed', 'Red light': 'redlight', 'Average speed': 'average' };
  const list = [];
  RAW.trim().split('\n').forEach((line, i) => {
    const [region, suburb, road, kind, lat, lon, zone] = line.split('|').map((s) => s.trim());
    list.push({ id: 'nzta-' + (i + 1), lat: parseFloat(lat), lon: parseFloat(lon), type: TYPES[kind] || 'speed', limit: null, dir: null, name: road + ', ' + suburb, region, zone: zone || null, src: 'NZTA official list (' + AS_OF + ')' });
  });
  root.NZTA_CAMERAS = { AS_OF, list };
})(typeof self !== 'undefined' ? self : this);
