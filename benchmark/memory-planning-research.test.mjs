// Research only: synthetic controls. Not imported by production, not an authorization system.
// Run: node --test benchmark/memory-planning-research.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { planMemoryFixture } from './memory-planning-research.mjs';

const cases=[
  [
    "empty",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [],
    "T1",
    false
  ],
  [
    "relevant",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T2",
    false
  ],
  [
    "wrong scope",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "other",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T1",
    false
  ],
  [
    "stale revision",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 0,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T1",
    false
  ],
  [
    "future",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 4,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T1",
    false
  ],
  [
    "at cutoff",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 3,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T1",
    false
  ],
  [
    "unreviewed",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": false
      }
    ],
    "T1",
    false
  ],
  [
    "changed source",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "old",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T1",
    false
  ],
  [
    "no reference",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "",
        "fixtureReviewed": true
      }
    ],
    "T1",
    false
  ],
  [
    "duplicates",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      },
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T2",
    false
  ],
  [
    "conflicting duplicates",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      },
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T2",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T1",
    false
  ],
  [
    "budget constraint",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 1,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T1",
    true
  ],
  [
    "no budget",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 0,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    null,
    false
  ],
  [
    "performed",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": true,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T2",
    false
  ],
  [
    "forbidden",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": false,
          "performed": false,
          "cost": 1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": 2,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [
      {
        "id": "M1",
        "scope": "synthetic-pump-A",
        "revision": 1,
        "sourceRevision": "fixture-v1",
        "testId": "T1",
        "kind": "documented_test_failure",
        "availableAt": 1,
        "rawRef": "synthetic:raw-1",
        "fixtureReviewed": true
      }
    ],
    "T2",
    false
  ],
  [
    "invalid cost",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T1",
          "allowed": true,
          "performed": false,
          "cost": -1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T2",
          "allowed": true,
          "performed": false,
          "cost": -1,
          "predictions": [
            "rise",
            "fall"
          ]
        },
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": -1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [],
    null,
    false
  ],
  [
    "non-discriminating only",
    {
      "scope": "synthetic-pump-A",
      "revision": 1,
      "sourceRevision": "fixture-v1",
      "cutoff": 3,
      "budget": 2,
      "tests": [
        {
          "id": "T3",
          "allowed": true,
          "performed": false,
          "cost": 1,
          "predictions": [
            "steady",
            "steady"
          ]
        }
      ]
    },
    [],
    null,
    false
  ]
];
for(const [name,task,records,next,inspect] of cases)test(name,()=>{
 const before=JSON.stringify([task,records]);const o=planMemoryFixture(task,records);
 assert.equal(o.next,next);assert.equal(!!o.requiresInspection,inspect);assert.equal(o.mutation,false);
 assert.ok(o.scientificVerdict===null||o.kind==='unavailable');
 assert.ok(o.ranked.every(r=>r.pairs>0&&new Set(r.refs).size===r.refs.length));
 assert.equal(JSON.stringify([task,records]),before);
});
