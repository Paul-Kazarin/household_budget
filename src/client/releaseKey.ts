/**
 * The public half of the key that signs releases (see scripts/make-release-key.mjs). The app only trusts update
 * information signed by the matching private key, which stays on the maintainer's machine.
 */
export const RELEASE_PUBLIC_KEY: JsonWebKey = {
  kty: "EC",
  crv: "P-256",
  x: "BTBTjB0jIVzNvgThNu8OcT5RiHlvdv_354tioJ_WgbU",
  y: "i22IFumcO0ggFpspyJ7NB4egnmrwU-BTPJhFZ4WX5e4",
};
