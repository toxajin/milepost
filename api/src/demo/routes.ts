// Synthetic fleet names point to public street addresses.
export const itineraries = {
  'Toronto to Hamilton': 68,
  'Niagara Falls to Toronto': 130,
  'Hamilton to Niagara Falls': 74,
  'Toronto to London': 194,
  'Toronto to Niagara Falls': 134,
  'Niagara Falls to London': 230,
  'Toronto to St. Catharines': 114,
  'Toronto to Barrie': 112,
  'Toronto to Oshawa': 62,
  'Toronto to Belleville': 192,
  'Toronto to Oakville': 46,
  'St. Catharines to Kitchener': 117,
  'Toronto to Stratford': 153,
  'Hamilton to Barrie': 164,
  'Toronto to Guelph': 99,
  'Niagara Falls to Oshawa': 184,
  'Toronto to Cambridge': 96,
} as const;
export const featuredRoute = 'Niagara Falls to Toronto';
export type Itinerary = keyof typeof itineraries;
export function isItinerary(input: unknown): input is Itinerary {
  return typeof input === 'string' && Object.prototype.hasOwnProperty.call(itineraries, input);
}

// The embed and the server use the same public civic addresses. The historical
// mileage above belongs to the fleet sample, independent of one-way routing.
export const buildings = {
  'Niagara Falls': {
    name: 'Niagara Falls City Hall',
    address: '4310 Queen St, Niagara Falls, ON, Canada',
  },
  Toronto: {
    name: 'Toronto City Hall',
    address: '100 Queen St W, Toronto, ON, Canada',
  },
  Hamilton: {
    name: 'Hamilton City Hall',
    address: '71 Main St W, Hamilton, ON, Canada',
  },
  London: {
    name: 'London City Hall',
    address: '300 Dufferin Ave, London, ON, Canada',
  },
  'St. Catharines': {
    name: 'St. Catharines City Hall',
    address: '50 Church St, St. Catharines, ON, Canada',
  },
  Barrie: {
    name: 'Barrie City Hall',
    address: '70 Collier St, Barrie, ON, Canada',
  },
  Oshawa: {
    name: 'Oshawa City Hall',
    address: '50 Centre St S, Oshawa, ON, Canada',
  },
  Belleville: {
    name: 'Belleville City Hall',
    address: '169 Front St, Belleville, ON, Canada',
  },
  Oakville: {
    name: 'Oakville Town Hall',
    address: '1225 Trafalgar Rd, Oakville, ON, Canada',
  },
  Kitchener: {
    name: 'Kitchener City Hall',
    address: '200 King St W, Kitchener, ON, Canada',
  },
  Stratford: {
    name: 'Stratford City Hall',
    address: '1 Wellington St, Stratford, ON, Canada',
  },
  Guelph: {
    name: 'Guelph City Hall',
    address: '1 Carden St, Guelph, ON, Canada',
  },
  Cambridge: {
    name: 'Cambridge City Hall',
    address: '50 Dickson St, Cambridge, ON, Canada',
  },
} as const;
export function stops(route: Itinerary) {
  const [from, to] = route.split(' to ') as [keyof typeof buildings, keyof typeof buildings];
  return { from: buildings[from], to: buildings[to] };
}
export function endpoints(route: Itinerary) {
  const { from, to } = stops(route);
  return { origin: from.address, destination: to.address };
}

// Only the two typed addresses can pass this boundary. No route options, caller
// URLs, other trip fields or provider parameters may be sent with them.
export type AddressPair = { origin: string; destination: string };
export type DriveRequest = Itinerary | AddressPair;
export function isAddressPair(input: unknown): input is AddressPair {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== 2 ||
    !Object.hasOwn(input, 'origin') ||
    !Object.hasOwn(input, 'destination')
  )
    return false;
  const { origin, destination } = input as AddressPair;
  const street = (value: unknown): value is string =>
    typeof value === 'string' &&
    value.length >= 4 &&
    value.length <= 120 &&
    value.trim() === value &&
    /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,#'’()&-]+$/u.test(value) &&
    /\p{L}{2}/u.test(value) &&
    !/\b(?:https?|www)\b|[\p{L}0-9-]+\.[a-z]{2,}\b/iu.test(value);
  return (
    street(origin) && street(destination) && origin.toLowerCase() !== destination.toLowerCase()
  );
}
export function namedRoute(pair: AddressPair) {
  return (Object.keys(itineraries) as Itinerary[]).find((route) => {
    const stored = endpoints(route);
    return stored.origin === pair.origin && stored.destination === pair.destination;
  });
}
export function addressTitle(pair: AddressPair) {
  return pair.origin + ' → ' + pair.destination;
}
export function addressPairFromLabel(label: string): AddressPair | null {
  const parts = label.split(' → ');
  const pair = { origin: parts[0], destination: parts[1] };
  return parts.length === 2 && isAddressPair(pair) ? pair : null;
}
