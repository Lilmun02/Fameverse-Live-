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

const participant = (id, role, sessionId = id) => ({
  user: { id }, role, user_session_id: sessionId,
});
const withCohost = (participants, roles = { host: 1, user: 3 }) => ({
  type: 'livestream', backstage: false, created_by: { id: 'host1' },
  current_session_id: 'session1', session: {
    id: 'session1', participants, participants_count_by_role: roles,
    anonymous_participant_count: 0,
  },
});
test('co-host using viewer role is excluded by identity', () => {
  const call = withCohost([
    participant('host1', 'host'), participant('cohost1', 'user'),
    participant('viewer1', 'user'), participant('viewer2', 'user'),
  ]);
  assert.equal(viewerCount(call, 'host1', 'cohost1'), 2);
});
test('co-host with provider cohost role is not subtracted twice', () => {
  const call = withCohost([
    participant('host1', 'host'), participant('cohost1', 'cohost'),
    participant('viewer1', 'user'),
  ], { host: 1, cohost: 1, user: 1 });
  assert.equal(viewerCount(call, 'host1', 'cohost1'), 1);
});
test('incomplete co-host snapshot never fabricates a viewer count', () => {
  const call = withCohost([participant('host1', 'host')]);
  assert.equal(viewerCount(call, 'host1', 'cohost1'), null);
});
test('disconnected co-host is not subtracted from a complete snapshot', () => {
  const call = withCohost([
    participant('host1', 'host'), participant('viewer1', 'user'),
    participant('viewer2', 'user'), participant('viewer3', 'user'),
  ]);
  assert.equal(viewerCount(call, 'host1', 'cohost1'), 3);
});
test('duplicate participant session cannot corrupt co-host count', () => {
  const call = withCohost([
    participant('host1', 'host'), participant('cohost1', 'user', 'same'),
    participant('viewer1', 'user', 'same'), participant('viewer2', 'user'),
  ]);
  assert.equal(viewerCount(call, 'host1', 'cohost1'), null);
});
