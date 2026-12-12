# Python-owned offline research core

Run from the repository root with Python 3.10+; no dependencies or internet are required.

```sh
python -m portal_core < request.json
```

Example request.json:

```json
{"synthetic_only":true,"operation":"experiment-cover","predictions":{"A":{"test-1":"yes"},"B":{"test-1":"no"}},"costs":{"test-1":1}}
```

The selection operation accepts a synthetic population with the existing bounded evidence-selection fields and an integer generation. See the differential tests for examples.

The two existing algorithms now have one implementation each under portal_core, with compatibility imports at their former script paths. The offline CLI is Python-owned. It emits a versioned synthetic-only result, never conducts an experiment or promotes a claim. No model, network, storage, or hosted endpoint is involved. The live JavaScript application, browser offline discovery and existing authorization remain unchanged; hosted integration is a distinct future qualification gate.

Verification: run the existing evidence-selection and experiment-cover unit tests, plus test_portal_core_cli.py. No language byte count alone establishes runtime migration.
