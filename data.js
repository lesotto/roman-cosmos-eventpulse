// EventPulse Cosmos — object catalog. Facts come from NASA's Roman first-image releases (Dec 7, 2026)
// unless marked `ref:"general"` (well-established reference values, not from the Roman releases).
window.NASA = {
  release: "https://www.nasa.gov/news-release/nasa-releases-first-images-from-nancy-grace-roman-space-telescope/",
  gallery: "https://science.nasa.gov/mission/roman-space-telescope/first-images/",
};

window.OBJECTS = [
  {
    id: "milkyway", group: "Roman First Images", name: "Milky Way Core", short: "MILKY WAY", tag: "CORE",
    kind: "image", img: "assets/img/milkyway.jpg", w: 2169, h: 2400, scene3d: "galaxy",
    place: "Galactic Center · Sagittarius", flag: "MW",
    stats: [["Stars", "300M+"], ["Pixels", "10 GP"], ["Fields", "28"], ["Captured", "< 1 day"]],
    about: "A 10-gigapixel mosaic stitched from 28 Roman fields of view, showing the crowded center of our galaxy. The supermassive black hole at the very core sits behind the fiery orange glow. This previews the Galactic Bulge Time-Domain Survey, which will watch slices of the core every 12 minutes for 438 days to find planets.",
    url: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-reveals-milky-way-heart-home-of-monster-black-hole/",
    hotspots: [
      { x: 40, y: 62, cat: "blackhole", t: "The galactic heart", d: "The fiery orange speck marks the crowded core of the Milky Way, home of its monster black hole and an entourage of smaller black holes Roman will probe in infrared." },
      { x: 56, y: 38, cat: "nebula", t: "Dark dust lanes", d: "Dense clouds of dust block background starlight. Roman's near-infrared vision sees through much of it, revealing stars reddened by intervening dust." },
      { x: 86, y: 41, cat: "nebula", t: "Star-forming region", d: "Swirls of sparkling stars glow like a pair of eyes in the upper right of the mosaic. New stars are bursting to life here." },
      { x: 30, y: 18, cat: "star", t: "A sea of 300 million stars", d: "Every point is a star. Roman will watch them flicker to catch microlensing events and about 100,000 transiting planets." },
      { x: 62, y: 82, cat: "star", t: "Red giant seismology", d: "Roman is expected to probe the interiors of 300,000 red giant stars through asteroseismology, reading the brightness waves caused by their turbulent interiors." }
    ]
  },
  {
    id: "carina", group: "Roman First Images", name: "Carina Nebula Complex", short: "CARINA", tag: "NEBULA",
    kind: "image", img: "assets/img/carina.jpg", w: 2400, h: 1491, scene3d: "galaxy",
    place: "Carina constellation · 7,500 ly", flag: "CA",
    stats: [["Distance", "7,500 ly"], ["Area", "19,000 ly²"], ["Stars", "2M+"], ["Captured", "9 hrs"]],
    about: "A billion-pixel mini mosaic of the star-forming Carina Nebula Complex, the largest high-resolution view ever made. It holds stars in nearly every stage of life. Previous telescopes would have needed over a month; Roman needed 9 hours across three fields of view.",
    url: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-sees-stellar-melting-pot-in-carina-nebula-complex/",
    hotspots: [
      { x: 45, y: 52, cat: "nebula", t: "Gum 31 bubble", d: "A cavity carved by the high-energy radiation of young stars in the open cluster NGC 3324." },
      { x: 50, y: 70, cat: "nebula", t: "Dust ridges and jets", d: "Young stars embedded in dense braids of dust blast out jets of plasma along the cavity edge.", crop: "assets/img/carina-cliffs.jpg" },
      { x: 77, y: 80, cat: "star", t: "Little Jewel Box (NGC 3293)", d: "An open cluster of spiky-looking stars. Its older stars can be compared with the younger ones in NGC 3324.", crop: "assets/img/carina-jewel.jpg" },
      { x: 68, y: 40, cat: "nebula", t: "Glowing red gas", d: "Ionized gas and dust light up where newborn stars heat their surroundings." },
      { x: 30, y: 43, cat: "star", t: "Twelve-point spikes", d: "Bright stars wear 12 pointy diffraction spikes because of the way light passes through Roman's optics." }
    ]
  },
  {
    id: "orion", group: "Roman First Images", name: "Orion Nebula", short: "ORION", tag: "NURSERY",
    kind: "image", img: "assets/img/orion.jpg", w: 2295, h: 2400, scene3d: "galaxy",
    place: "Sword of Orion · 1,500 ly", flag: "OR",
    stats: [["Distance", "1,500 ly"], ["Area", "1,800 ly²"], ["Fields", "8"], ["Captured", "10 hrs"]],
    about: "The nearest massive star-forming region to Earth, imaged across eight fields. It was not in the original commissioning plan; the team seized an opening. Roman extends Hubble-like detail across the whole nebula and even spotted a previously uncatalogued spiral galaxy shining through the dust.",
    url: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-image-of-orion-nebula-showcases-widespread-star-birth/",
    hotspots: [
      { x: 51, y: 47, cat: "star", t: "The bright core", d: "The heart of the nebula, where massive young stars light up and carve the surrounding gas." },
      { x: 52, y: 56, cat: "nebula", t: "Main chasm", d: "The bowl of the Orion Nebula, carved by stellar winds unleashed by stars in the core." },
      { x: 68, y: 16, cat: "nebula", t: "Smaller chasm", d: "A smaller bowl filled with ionizing radiation from the bright stars within it." },
      { x: 55, y: 34, cat: "nebula", t: "Embedded stars and jets", d: "Deeply embedded stars with Herbig-Haro jets. Outflows light up molecular hydrogen when they slam into dust and gas." },
      { x: 84, y: 66, cat: "galaxy", t: "Galaxies behind the dust", d: "Background galaxies appear as small red disks. Astronomers found a previously uncatalogued spiral galaxy shining through the dust." }
    ]
  },
  {
    id: "lmc", group: "Roman First Images", name: "Large Magellanic Cloud", short: "LMC", tag: "DWARF",
    kind: "image", img: "assets/img/lmc.jpg", w: 2400, h: 1433, scene3d: "universe",
    place: "Satellite of the Milky Way", flag: "LM",
    stats: [["Stars", "10M+"], ["Type", "Dwarf"], ["Purpose", "Calibration"], ["Distance*", "~160k ly"]],
    statNote: "*Distance is a general reference value, not from the Roman release.",
    about: "Roman imaged the off-center bar of the Large Magellanic Cloud to calibrate itself on well-studied stars. Stitched together like a flipbook, the observations catch variable stars brightening and dimming, including eclipsing binaries and RR Lyrae stars that anchor cosmic distance measurements.",
    url: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-captures-oddball-stars-blinking-in-large-magellanic-cloud/",
    hotspots: [
      { x: 50, y: 42, cat: "star", t: "The cockeyed bar", d: "The densest band of stars, usually right at a galaxy's center, is noticeably offset because the Milky Way and the Small Magellanic Cloud both tug on the LMC." },
      { x: 68, y: 68, cat: "nebula", t: "Glowing nebula", d: "Gas clouds lit by young stars. The LMC's chemistry resembles early-universe galaxies, making it a model for early star formation." },
      { x: 42, y: 72, cat: "nebula", t: "Star-forming shell", d: "An arc of glowing gas around a young star group, one of several nebulae NASA highlights in this field.", crop: "assets/img/lmc-cluster.jpg" },
      { x: 14, y: 31, cat: "star", t: "Variable stars", d: "Eclipsing binaries, RR Lyrae and Cepheids live here. Their regular dimming reveals masses, sizes and true brightness, a key anchor for distances across the universe." }
    ]
  },
  {
    id: "fornax", group: "Roman First Images", name: "Fornax A", short: "FORNAX A", tag: "MERGER",
    kind: "image", img: "assets/img/fornax.jpg", w: 2400, h: 1584, scene3d: "universe",
    place: "Fornax Cluster · 65M ly", flag: "FX",
    stats: [["Distance", "65M ly"], ["Captured", "9 hrs"], ["Frames", "1"], ["Merger", "~3B yrs"]],
    about: "The first high-resolution panoramic view of Fornax A (NGC 1316) and its spiral neighbor NGC 1317, in a single Roman snapshot. Before Roman, similar quality would have taken a mosaic of more than 100 images. Its shells of stars are fossil traces of a merger that began around 3 billion years ago.",
    url: "https://science.nasa.gov/missions/roman-space-telescope/in-single-new-image-nasas-roman-captures-galaxy-in-flux/",
    hotspots: [
      { x: 47, y: 45, cat: "galaxy", t: "Fornax A core", d: "The bright, dusty core of NGC 1316, where an influx of gas from mergers feeds the center." },
      { x: 36, y: 37, cat: "galaxy", t: "NGC 1317", d: "The textbook spiral neighbor keeps its well-defined arms and a bright ring of young stars around its core." },
      { x: 33, y: 66, cat: "galaxy", t: "Stellar shells", d: "Concentric shells and streams are made of countless stars, stripped from galaxies that merged in." },
      { x: 67, y: 54, cat: "galaxy", t: "Background galaxies", d: "Many galaxies, including merging pairs and hazy dwarfs, sit far behind Fornax A." },
      { x: 89, y: 20, cat: "star", t: "Foreground star", d: "A bright star in our own galaxy, wearing Roman's signature diffraction spikes." }
    ]
  },
  {
    id: "abell", group: "Roman First Images", name: "Abell 3128", short: "ABELL", tag: "3128",
    kind: "image", img: "assets/img/abell.jpg", w: 2400, h: 1626, scene3d: "universe",
    place: "Galaxy cluster · 800M ly", flag: "AB",
    stats: [["Distance", "800M ly"], ["Members", "100s"], ["Captured", "10 hrs"], ["Spectra", "Yes"]],
    about: "A single deep-field snapshot of a galaxy cluster with a few hundred members. It is the only first image with spectra, the wavelength patterns that encode distance and composition. The outline is the real shape of Roman's 300-megapixel Wide Field Instrument, a view larger than the full Moon.",
    url: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-reveals-cosmic-confetti-sprinkled-in-distant-galaxy-cluster/",
    hotspots: [
      { x: 51, y: 33, cat: "galaxy", t: "Cluster core", d: "Giant galaxies at the heart of Abell 3128. Clusters like this help map dark matter and dark energy." },
      { x: 57, y: 21, cat: "galaxy", t: "Face-on spirals", d: "A lucky alignment shows galaxies face-on, revealing inner structure and swirling arms." },
      { x: 40, y: 52, cat: "galaxy", t: "Early-universe dots", d: "Red and orange dots are galaxies millions to billions of light-years farther away, some of the earliest in cosmic history." },
      { x: 32, y: 79, cat: "star", t: "Foreground star", d: "A bright Milky Way star in front of the cluster." },
      { x: 76, y: 62, cat: "galaxy", t: "Merging tangle", d: "Merging galaxies and a jellyfish galaxy trailing stars appear across the field." }
    ]
  },
  {
    id: "betacar", group: "Roman First Images", name: "Beta Carinae", short: "BETA CAR", tag: "MASK",
    kind: "image", img: "assets/img/betacar.jpg", w: 1600, h: 900, scene3d: "galaxy",
    place: "Miaplacidus · 113 ly", flag: "BC",
    stats: [["Distance", "113 ly"], ["Test", "Glare mask"], ["Goal", "10M× fainter"], ["Science", "Jan 2027"]],
    about: "In this observation it is what you do not see that matters. Roman's Coronagraph Instrument used masks and deformable mirrors to suppress the glare of Beta Carinae, proving the technique it will use to directly image planets and dusty disks around other stars.",
    url: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-successfully-masks-glare-of-nearby-star-beta-carinae/",
    hotspots: [
      { x: 50, y: 50, cat: "star", t: "Suppressed starlight", d: "The star's light is cancelled so that reflected light from orbiting planets could shine through. Stars can be hundreds of millions of times brighter than their planets." },
      { x: 28, y: 30, cat: "star", t: "The target: Jupiter twins", d: "Roman will search for Jupiter-size planets around Sun-like stars, at orbits similar to Jupiter's, once science operations begin by January 1, 2027." }
    ]
  },
  {
    id: "solar", group: "Solar Systems", name: "Our Solar System", short: "SOLAR", tag: "SYSTEM",
    kind: "3d", scene3d: "solar", place: "Home · 1 AU = Earth–Sun", flag: "SS", ref: "general",
    stats: [["Planets", "8"], ["Neptune", "30 AU"], ["Earth year", "365 d"], ["Jupiter", "11.9 yr"]],
    statNote: "Orbital values are standard reference data. Distances are compressed for display.",
    about: "A live orrery of the eight planets, each moving at its true relative orbital speed. Roman's coronagraph is built to find Jupiter-like worlds around other Sun-like stars, so this is the template it is hunting for.",
    url: "https://science.nasa.gov/solar-system/",
    hotspots: []
  },
  {
    id: "galaxy3d", group: "Galaxy and Universe", name: "Milky Way 3D Map", short: "GALAXY", tag: "3D MAP",
    kind: "3d", scene3d: "galaxy", place: "Where Roman looked, in our galaxy", flag: "3D", ref: "general",
    stats: [["Sun to core*", "~26k ly"], ["Orion", "1,500 ly"], ["Carina", "7,500 ly"], ["Beta Car", "113 ly"]],
    statNote: "*Sun-to-core distance and galaxy structure are general reference values. Positions are schematic.",
    about: "A schematic 3D Milky Way showing where each Roman target sits relative to the Sun. The galaxy's shape is illustrative, not a measured map.",
    url: NASA.gallery, hotspots: []
  },
  {
    id: "universe", group: "Galaxy and Universe", name: "Cosmic Distance Ladder", short: "UNIVERSE", tag: "SCALE",
    kind: "3d", scene3d: "universe", place: "From the Sun to 800 million light-years", flag: "U", ref: "general",
    stats: [["LMC*", "~160k ly"], ["Fornax A", "65M ly"], ["Abell 3128", "800M ly"], ["Scale", "Log"]],
    statNote: "*LMC distance is a general reference value. Axis is logarithmic.",
    about: "A logarithmic flight from our solar system out past the Milky Way to the galaxies in Roman's first images. Each step out is ten times farther than the last.",
    url: NASA.gallery, hotspots: []
  }
];

window.FEED = [
  { type: "news", t: "NASA Releases First Images From Roman", d: "Dec 7, 2026 · Unveiled at AGU in San Francisco", u: "https://www.nasa.gov/news-release/nasa-releases-first-images-from-nancy-grace-roman-space-telescope/", img: "assets/img/milkyway-thumb.jpg" },
  { type: "photo", t: "Carina: a stellar melting pot", d: "Billion-pixel mosaic, 2M+ stars", u: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-sees-stellar-melting-pot-in-carina-nebula-complex/", img: "assets/img/carina-thumb.jpg", obj: "carina" },
  { type: "photo", t: "Orion: widespread star birth", d: "Eight fields, 10 hours", u: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-image-of-orion-nebula-showcases-widespread-star-birth/", img: "assets/img/orion-thumb.jpg", obj: "orion" },
  { type: "news", t: "Fornax A: a galaxy in flux", d: "One snapshot replaced 100+ images", u: "https://science.nasa.gov/missions/roman-space-telescope/in-single-new-image-nasas-roman-captures-galaxy-in-flux/", img: "assets/img/fornax-thumb.jpg", obj: "fornax" },
  { type: "photo", t: "Abell 3128: cosmic confetti", d: "The only first image with spectra", u: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-reveals-cosmic-confetti-sprinkled-in-distant-galaxy-cluster/", img: "assets/img/abell-thumb.jpg", obj: "abell" },
  { type: "news", t: "LMC: oddball stars blinking", d: "Variable stars anchor cosmic distances", u: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-captures-oddball-stars-blinking-in-large-magellanic-cloud/", img: "assets/img/lmc-thumb.jpg", obj: "lmc" },
  { type: "news", t: "Coronagraph masks Beta Carinae", d: "Proof of planet-imaging technology", u: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-successfully-masks-glare-of-nearby-star-beta-carinae/", img: "assets/img/betacar-thumb.jpg", obj: "betacar" },
  { type: "stat", t: "10+ billion pixels", d: "Largest first image (Milky Way core)", u: "https://www.nasa.gov/news-release/nasa-releases-first-images-from-nancy-grace-roman-space-telescope/" },
  { type: "stat", t: "Launched Aug. 30, 2026", d: "Full science operations by Jan. 1, 2027", u: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-image-of-orion-nebula-showcases-widespread-star-birth/" },
  { type: "stat", t: "691 square degrees", d: "Galactic Plane Survey main area, 22.5 days", u: "https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-sees-stellar-melting-pot-in-carina-nebula-complex/" }
];

window.MISSION = [
  ["Launch", "Aug. 30, 2026"], ["First images", "Dec. 7, 2026 (7 images)"], ["Largest image", "10+ billion pixels"],
  ["Camera", "300-megapixel Wide Field Instrument"], ["Science ops", "By Jan. 1, 2027"], ["Primary mission", "5 years"]
];
window.SURVEYS = [
  { t: "Galactic Bulge Time-Domain Survey", d: "Views slices of the galactic core every 12 minutes across 438 days to catch microlensing planets and about 100,000 transiting worlds.", o: "milkyway" },
  { t: "Galactic Plane Survey", d: "One month of observations over two years, covering 691 square degrees and tens of billions of stars.", o: "carina" },
  { t: "High-Latitude Wide-Area Survey", d: "Captures millions of galaxies and catalogs mergers like Fornax A to map dark energy and dark matter.", o: "fornax" },
  { t: "Coronagraph technology demo", d: "Aims to see planets and disks 10 million times fainter than their host star.", o: "betacar" }
];

window.CHIPS = {
  default: ["What did Roman just release?", "Why is Roman faster than Hubble?", "How does Roman find planets?"],
  milkyway: ["What's at the galactic core?", "How many stars are in this image?", "What is microlensing?"],
  carina: ["What carved the Gum 31 bubble?", "What is the Little Jewel Box?", "How far away is Carina?"],
  orion: ["What are proplyds?", "Why wasn't Orion planned?", "What galaxy was found in the dust?"],
  lmc: ["Why is the bar cockeyed?", "What are RR Lyrae stars?", "Why image the LMC first?"],
  fornax: ["What are the shells of stars?", "How long did this take?", "What is NGC 1317?"],
  abell: ["Why does this image have spectra?", "What are the red dots?", "How does this help with dark matter?"],
  betacar: ["What is a coronagraph?", "Does Beta Car have planets?", "When does planet hunting start?"],
  solar: ["What kind of planets will Roman find?", "How does Roman find planets?", "What is the habitable zone?"],
  galaxy3d: ["Where is Carina from the Sun?", "What's at the galactic core?", "How far is Orion?"],
  universe: ["How far is Abell 3128?", "What is the Fornax Cluster?", "What is dark energy?"]
};
