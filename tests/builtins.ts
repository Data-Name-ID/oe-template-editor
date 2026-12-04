// The game's built-in templates are not part of the repository (their publication is not cleared).
// Put them into reference/builtin-templates/ (ignored by git) to run the tests that read them;
// without them those tests are skipped.
import fs from 'node:fs'
import path from 'node:path'
import { it } from 'vitest'

export const builtinsDir = path.resolve(__dirname, '../reference/builtin-templates')
export const haveBuiltins = fs.existsSync(builtinsDir) && fs.readdirSync(builtinsDir).some(f => f.endsWith('.rmg.json'))
/** Built-in template file names, or none when the templates are not present. */
export const builtinFiles = (): string[] => (haveBuiltins ? fs.readdirSync(builtinsDir).filter(f => f.endsWith('.rmg.json')) : [])
/** A test that needs the built-in templates. */
export const itB = it.skipIf(!haveBuiltins)
