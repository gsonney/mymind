import { defineConfig } from '@adonisjs/core/bodyparser'

const bodyParserConfig = defineConfig({
  /**
   * Parse request bodies for these HTTP methods.
   * Keep this aligned with methods that receive payloads in your routes.
   */
  allowedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'],

  /**
   * Config for the JSON parser.
   */
  // Seul le JSON est accepté : pas de formulaires ni de multipart (API locale).
  form: { types: [] },
  raw: { types: [] },
  multipart: { autoProcess: false, types: [] },

  json: {
    /**
     * Normalize empty string values to null.
     */
    convertEmptyStringsToNull: false,

    /**
     * Limite de taille du corps JSON (cartes).
     */
    limit: '5mb',

    /**
     * Content types handled by the JSON parser.
     */
    types: [
      'application/json',
      'application/json-patch+json',
      'application/vnd.api+json',
      'application/csp-report',
    ],
  },
})

export default bodyParserConfig
