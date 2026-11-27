// facilities data
// this is where we store all the facility information

/** Default hours — matches server/db seed (facility_hours) for non-DiSanto facilities */
const SCHEDULE_STANDARD = {
  weekday: { open: "06:30", close: "23:00" },
  weekend: { open: "10:00", close: "22:00" },
};

/** DiSanto Field — 6:00–23:00 every day in DB seed */
const SCHEDULE_DISANTO = {
  weekday: { open: "06:00", close: "23:00" },
  weekend: { open: "06:00", close: "23:00" },
};

const facilities = [
  {
    id: "veale-courts",
    name: "Veale Basketball Courts",
    position: [41.501385, -81.60553],
    description: "3 basketball courts + 200 meter track",
    fullDescription: "The Veale Basketball Courts are a popular place to play pickup sports, join IM and Club Sports, and stay active.",
    category: "courts",
    amenities: ["courts, track, sports equipment", "southside"],
    hours: {
      weekday: "6:30 AM - 11:00 PM",
      weekend: "10:00 AM - 10:00 PM",
    },
    schedule: SCHEDULE_STANDARD,
    capacity: "100",
    tags: ["basketball", "club sports", "IM Sports", "track", "southside"],
    is_available: true,
    last_updated: "04/05/2026",
  },
  {
    id: "veale-cardio",
    name: "Veale Cardio Room",
    position: [41.501015, -81.606306],
    description: "Treadmills, exercise bikes, and light freeweights",
    fullDescription: "The Veale Cardio Room has dozens of treadmills, stationary bikes, and other machines to enjoy exercise with a view of the campus.",
    category: "fitness",
    amenities: ["treadmills, bikes, freeweights, mats"],
    hours: {
      weekday: "6:30 AM - 11:00 PM",
      weekend: "10:00 AM - 10:00 PM",
    },
    schedule: SCHEDULE_STANDARD,
    capacity: "50",
    tags: ["cardio", "running", "biking", "southside"],
    is_available: true,
    last_updated: "04/05/2026",
  },
  {
    id: "veale-weight-room",
    name: "Veale Weight Room",
    position: [41.500689, -81.60634],
    description: "Full weight room with machines and freeweights",
    fullDescription: "The Veale Weight Room has machines, dumbbells, and barbells to help students and staff get stronger.",
    category: "fitness",
    amenities: ["barbells, dumbells, weight machines, bands, rollers, benches"],
    hours: {
      weekday: "6:30 AM - 11:00 PM",
      weekend: "10:00 AM - 10:00 PM",
    },
    schedule: SCHEDULE_STANDARD,
    capacity: "75",
    tags: ["weights", "weightlifting", "southside"],
    is_available: true,
    last_updated: "04/05/2026",
  },
  {
    id: "disanto",
    name: "DiSanto Field",
    position: [41.51346, -81.60365],
    description: "Turf field + 400 meter track",
    fullDescription: "DiSanto is the home of CWRU's football team, and hosts practices and games for varsity and club field sports.",
    category: "outdoor",
    amenities: ["football field"],
    hours: {
      weekday: "6:00 AM - 11:00 PM",
      weekend: "6:00 AM - 11:00 PM",
    },
    schedule: SCHEDULE_DISANTO,
    capacity: "1000",
    tags: ["football", "soccer", "field", "northside"],
    is_available: true,
    last_updated: "04/05/2026",
  },
  {
    id: "wyant",
    name: "Wyant Athletic Center",
    position: [41.514456, -81.60335],
    description: "Weight training, machines, and cardio room",
    fullDescription: "Wyant Athletic Center is a comprehensive center for exercise on campus",
    category: "fitness",
    amenities: ["dumbbells, barbells, weight machines, cardio machines"],
    hours: {
      weekday: "6:30 AM - 11:00 PM",
      weekend: "10:00 AM - 10:00 PM",
    },
    schedule: SCHEDULE_STANDARD,
    capacity: "100",
    tags: ["weights", "weightlifting", "cardio", "northside"],
    is_available: true,
    last_updated: "04/05/2026",
  },
  {
    id: "horsburgh",
    name: "Horsburgh Gymnasium",
    position: [41.50089, -81.606631],
    description: "Official CWRU basketball court",
    fullDescription: "The Horsburgh Gymnasium is home to CWRU's varsity basketball teams and their practices",
    category: "courts",
    amenities: ["basketball courts"],
    hours: {
      weekday: "6:30 AM - 11:00 PM",
      weekend: "10:00 AM - 10:00 PM",
    },
    schedule: SCHEDULE_STANDARD,
    capacity: "300",
    tags: ["basketball", "courts", "southside"],
    is_available: true,
    last_updated: "04/05/2026",
  },
  {
    id: "van-horn",
    name: "Van Horn Field",
    position: [41.501836, -81.606165],
    description: "Grass field space",
    fullDescription: "A grass field outside of Veale that hosts practices and games for IM and Club Sports.",
    category: "outdoor",
    amenities: ["grass field"],
    hours: {
      weekday: "6:30 AM - 11:00 PM",
      weekend: "10:00 AM - 10:00 PM",
    },
    schedule: SCHEDULE_STANDARD,
    capacity: "50",
    tags: ["field", "soccer"],
    is_available: true,
    last_updated: "04/05/2026",
  },
  {
    id: "veale-natatorium",
    name: "Veale Natatorium",
    position: [41.50089, -81.606633],
    description: "CWRU Swimming Pool",
    fullDescription: "Hosts open hours for student and staff swim along with the CWRU swimming and diving team",
    category: "fitness",
    amenities: ["swimming pool, locker room"],
    hours: {
      weekday: "6:30 AM - 11:00 PM",
      weekend: "10:00 AM - 10:00 PM",
    },
    schedule: SCHEDULE_STANDARD,
    capacity: "100",
    tags: ["swimming", "diving", "southside"],
    is_available: true,
    last_updated: "04/05/2026",
  },
];

// export the facilities array as default
export default facilities;

// function to find a facility by its id
export function getFacilityById(id) {
  // loop through all facilities and find the one with matching id
  for (let i = 0; i < facilities.length; i++) {
    const facility = facilities[i];
    if (facility.id === id) {
      return facility;
    }
  }
  // return null if not found
  return null;
}

// function to get all facilities in a category
export function getFacilitiesByCategory(category) {
  const result = [];
  for (let i = 0; i < facilities.length; i++) {
    const facility = facilities[i];
    if (facility.category === category) {
      result.push(facility);
    }
  }
  return result;
}

// function to get list of all categories
export function getCategories() {
  const categories = [];
  for (let i = 0; i < facilities.length; i++) {
    const category = facilities[i].category;
    // only add if not already in list
    let alreadyExists = false;
    for (let j = 0; j < categories.length; j++) {
      if (categories[j] === category) {
        alreadyExists = true;
      }
    }
    if (alreadyExists === false) {
      categories.push(category);
    }
  }
  return categories;
}
