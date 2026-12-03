import test from 'node:test';
import assert from 'node:assert/strict';
import { viewerCount } from './viewer-count.mjs';

const fixtures = [
  [
    {
      "type": "livestream",
      "backstage": false,
      "created_by": {
        "id": "host1"
      },
      "current_session_id": "s1",
      "session": {
        "id": "s1",
        "participants_count_by_role": {
          "host": 1,
          "user": 3,
          "cohost": 1
        },
        "anonymous_participant_count": 2
      }
    },
    "host1",
    5
  ],
  [
    {
      "type": "livestream",
      "backstage": true,
      "created_by": {
        "id": "host1"
      },
      "current_session_id": "s1",
      "session": {
        "id": "s1",
        "participants_count_by_role": {
          "host": 1,
          "user": 3,
          "cohost": 1
        },
        "anonymous_participant_count": 2
      }
    },
    "host1",
    null
  ],
  [
    {
      "type": "livestream",
      "backstage": false,
      "created_by": {
        "id": "host1"
      },
      "current_session_id": "s1",
      "session": {
        "id": "s1",
        "participants_count_by_role": {
          "host": 1,
          "user": 3,
          "cohost": 1
        },
        "anonymous_participant_count": 2
      }
    },
    "other",
    null
  ],
  [
    {
      "type": "livestream",
      "backstage": false,
      "created_by": {
        "id": "host1"
      },
      "current_session_id": "s1",
      "session": {
        "id": "s1",
        "participants_count_by_role": {
          "host": 1,
          "user": 3,
          "cohost": 1
        },
        "anonymous_participant_count": 2,
        "live_ended_at": "ended"
      }
    },
    "host1",
    null
  ],
  [
    {
      "type": "livestream",
      "backstage": false,
      "created_by": {
        "id": "host1"
      },
      "current_session_id": "s1",
      "session": {
        "id": "s1",
        "participants_count_by_role": {
          "host": 1
        },
        "anonymous_participant_count": 2
      }
    },
    "host1",
    2
  ],
  [
    {
      "type": "livestream",
      "backstage": false,
      "created_by": {
        "id": "host1"
      },
      "current_session_id": "s1",
      "session": {
        "id": "s1",
        "participants_count_by_role": {
          "host": 1
        },
        "anonymous_participant_count": 0
      }
    },
    "host1",
    0
  ],
  [
    {
      "type": "livestream",
      "backstage": false,
      "created_by": {
        "id": "host1"
      },
      "current_session_id": "s1",
      "session": {
        "id": "s1",
        "participants_count_by_role": {
          "host": 1,
          "user": -1
        },
        "anonymous_participant_count": 2
      }
    },
    "host1",
    null
  ],
  [
    {
      "type": "livestream",
      "backstage": false,
      "created_by": {
        "id": "host1"
      },
      "current_session_id": "s1",
      "session": {
        "id": "s1",
        "participants_count_by_role": {
          "host": 1,
          "anonymous": 2
        },
        "anonymous_participant_count": 2
      }
    },
    "host1",
    null
  ]
];
for (const [index, [call, host, expected]] of fixtures.entries()) {
  test('provider count fixture ' + index, () => {
    assert.equal(viewerCount(call, host), expected);
  });
}
