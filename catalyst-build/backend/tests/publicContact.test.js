import test from "node:test";
import assert from "node:assert/strict";
import { choosePublicAddress, extractPublicContact, isBusinessWebsite } from "../services/publicContactService.js";

test("prefers a public IPv4 address when a site also has IPv6", () => {
  assert.deepEqual(choosePublicAddress([
    { address: "2606:4700:3035::6815:5fa", family: 6 },
    { address: "104.21.5.250", family: 4 },
  ]), { address: "104.21.5.250", family: 4 });
  assert.throws(() => choosePublicAddress([{ address: "127.0.0.1", family: 4 }]));
  assert.throws(() => choosePublicAddress([
    { address: "104.21.5.250", family: 4 },
    { address: "127.0.0.1", family: 4 },
  ]));
  assert.throws(() => choosePublicAddress([{ address: "::ffff:127.0.0.1", family: 6 }]));
});

test("reads publicly listed mail and phone links", () => {
  assert.deepEqual(extractPublicContact('<a href="mailto:hello@studio.example">Email</a><a href="tel:+919876543210">Call</a>'), {
    email: "hello@studio.example",
    phone: "+919876543210",
  });
});

test("does not mistake scripts or unrelated numbers for a public phone", () => {
  assert.deepEqual(extractPublicContact('<script>const ref=123456789012;</script><p>Order 123456789012</p>'), {});
});

test("only public HTTPS business websites qualify for contact lookup", () => {
  assert.equal(isBusinessWebsite("https://example.com/contact"), true);
  for (const url of ["http://example.com", "https://127.0.0.1", "https://localhost", "https://practo.com/clinics", "https://exa.ai/library/places", "https://example.com:8443/"]) {
    assert.equal(isBusinessWebsite(url), false, url);
  }
});
