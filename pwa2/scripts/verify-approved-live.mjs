import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

// CEO-approved Live baseline f1b6bbecd7f8402dad1d097eb5f5a627f7936681.
// Changing these fingerprints requires explicit CEO authorization.
const baseline = {
  "host-live.jsx": "edb6cc5a78befffd99a980f87f67b4c51cb1d7c1148bcc86d7667073facf672f",
  "host-live.css": "05cc2d17b586e08787f4a3aba3289233379ebafe3426cf71e581480749b43ab0",
  "host-capture.mjs": "4778f631af5c23c356da30f15ce0eca9cc55fb23d5db9bf501c313cd80f22240",
  "host-transport.mjs": "46f25edd4bd958e4faaa60cfecd9b1c2285f6fc00d2e5774c36dca1c7f3ff037",
  "viewer-live.jsx": "3f9ab7665e0ff932170d273409c092e7a107debaa5b5ae52469f997d26cf6564",
  "viewer-live.css": "288eb45b16556fd98ebd64469cdb9181d64749717abdce08f03bb8404f665c6b",
  "viewer-transport.mjs": "b6090d95c7ad83ae80fd12f71ce5fe2730f47dbb1ff53359f20765019a2bb80c",
  "live-header.jsx": "f420c5749240cf8047821eedbd07da07d6576df3995b77acb1816393c023b812",
  // DOT-012A: CEO explicitly authorized removing only the fake Rose trigger.
  "live-action-buttons.jsx": "115b7082b4b24b4f4eb7becb8d893760c34a9bd8737a8e608fa7928e753f7f32",
  "live-room-panel.jsx": "658e40d78c2d88211e42fb30416c78640bd291e17a237f28d6d2fd3befca5586",
  "live-room-panel.css": "935d0427b4816be5f1640bc48b53c10847022ca2e7a9f9c8fe7b1170ce476306",
  "cohost-stage.jsx": "b00495408464e94233afc662acfed370056dda675ff34bb7faa5515fdc65685d",
  "cohost-stage.css": "84bf0ea0aadee40b54afbcf2666830b9037d9b8c93de727e7dbbcb606864e496",
  "live-interactions.jsx": "3338004384e64bd5892fe562e22194196b104856daf261c9a7bf36ccf56a6bea"
};

export function verifyLive(read = file => readFileSync(new URL('../src/'+file, import.meta.url))) {
  for (const [file, expected] of Object.entries(baseline)) {
    const actual = createHash('sha256').update(read(file)).digest('hex');
    if (actual !== expected) throw Error('CEO authorization required for approved Live change in '+file);
  }
}

verifyLive();
