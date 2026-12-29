// The build under test: same code, pointed at the stand-in database.
import {execFileSync} from 'node:child_process'
execFileSync('node', ['tools/build.mjs', 'test-output/site'], {stdio: 'inherit', env: {...process.env, CMS: 'off', SEED: 'tests/fixtures/demo.mjs', SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'sb_publishable_test'}})
