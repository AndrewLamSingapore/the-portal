// Research only: synthetic controls. Not imported by production, not an authorization system.
// Run: node --test benchmark/memory-planning-research.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
function planMemoryFixture(task, records=[]){
 const validText=x=>typeof x==="string"&&x.trim().length>0;
 const unavailable=reason=>({kind:"unavailable",reason,next:null,ranked:[],mutation:false});
 if(!task||!validText(task.scope)||!validText(task.sourceRevision)||!Number.isSafeInteger(task.revision)||!Number.isFinite(task.cutoff)||!Number.isFinite(task.budget)||task.budget<0||!Array.isArray(task.tests)||task.tests.length>100||!Array.isArray(records)||records.length>100)return unavailable("invalid_fixture");
 const ids=task.tests.map(t=>t?.id),n=task.tests[0]?.predictions?.length;
 if(new Set(ids).size!==ids.length||!task.tests.every(t=>validText(t.id)&&typeof t.allowed==="boolean"&&typeof t.performed==="boolean"&&Number.isFinite(t.cost)&&t.cost>0&&Array.isArray(t.predictions)&&n>=2&&n<=8&&t.predictions.length===n&&t.predictions.every(validText)))return unavailable("invalid_test_plan");
 const grouped=new Map();
 for(const m of records){if(!m||!validText(m.id))continue;const list=grouped.get(m.id)||[];list.push(m);grouped.set(m.id,list)}
 const accepted=[];
 for(const list of grouped.values()){
  const fingerprint=m=>JSON.stringify([m.scope,m.revision,m.sourceRevision,m.testId,m.kind,m.availableAt,m.rawRef,m.fixtureReviewed]);
  if(new Set(list.map(fingerprint)).size!==1)continue;
  const m=list[0];
  if(m.fixtureReviewed===true&&m.scope===task.scope&&m.revision===task.revision&&m.sourceRevision===task.sourceRevision&&m.kind==="documented_test_failure"&&Number.isFinite(m.availableAt)&&m.availableAt<task.cutoff&&validText(m.rawRef)&&ids.includes(m.testId))accepted.push(m);
 }
 const ranked=task.tests.filter(t=>t.allowed&&!t.performed&&t.cost<=task.budget).map(t=>{
  const pairs=t.predictions.reduce((sum,x,i,a)=>sum+a.slice(i+1).filter(y=>y!==x).length,0);
  const refs=accepted.filter(m=>m.testId===t.id).map(m=>m.id).sort();
  return {id:t.id,pairs,cost:t.cost,reviewRequired:refs.length>0,refs};
 }).filter(t=>t.pairs>0).sort((a,b)=>b.pairs-a.pairs||Number(a.reviewRequired)-Number(b.reviewRequired)||a.cost-b.cost||(a.id<b.id?-1:a.id>b.id?1:0));
 // Never suppress valid replication: a flagged test remains visible, and
 // execution of a flagged next test requires inspection rather than approval.
 const first=ranked[0];
 return {kind:"synthetic_plan",next:first?.id||null,ranked,requiresInspection:!!first?.reviewRequired,mutation:false,scientificVerdict:null};
}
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
