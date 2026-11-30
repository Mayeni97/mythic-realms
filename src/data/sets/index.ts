// Every card set file in this folder, by set name. The name must match the file
// name (core.json is "core") and every card's set field. To add a set, add its
// JSON file here and import it below. A test fails if a file is left out.
import core from './core.json'

export const SET_FILES: Readonly<Record<string, unknown>> = {
  core,
}
