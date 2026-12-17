import type { AddressPair } from '../../api/src/demo/routes';

// Use the Google Maps directions viewer directly. No provider key or trip
// metadata belongs in the frame URL.
export function directionsFrame({ origin, destination }: AddressPair) {
  return (
    'https://www.google.com/maps?' +
    new URLSearchParams({
      saddr: origin,
      daddr: destination,
      dirflg: 'd',
      output: 'embed',
    })
  );
}
