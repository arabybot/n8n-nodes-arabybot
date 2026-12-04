'use strict';

const Module = require('module');
const path = require('path');

const stub = path.join(__dirname, 'stubs', 'n8n-workflow.js');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === 'n8n-workflow') return stub;
  return resolve.call(this, request, ...rest);
};

const { ArabyBotSendApi } = require('../credentials/ArabyBotSendApi.credentials.js');
const { ArabyBotStoreApi } = require('../credentials/ArabyBotStoreApi.credentials.js');
const { ArabyBotOtpApi } = require('../credentials/ArabyBotOtpApi.credentials.js');

const CREDS = {
  arabyBotSendApi: { type: new ArabyBotSendApi(), values: { apiKey: 'abk_test' } },
  arabyBotStoreApi: { type: new ArabyBotStoreApi(), values: { apiKey: 'abst_test' } },
  arabyBotOtpApi: { type: new ArabyBotOtpApi(), values: { publicKey: 'ab_otp_pub', secret: 'sk_otp_secret' } },
};

/** What n8n does with a credential's `authenticate` before the request leaves. */
async function authenticate(name, options) {
  const { type, values } = CREDS[name];
  if (typeof type.authenticate === 'function') return type.authenticate(values, options);
  const headers = { ...(options.headers || {}) };
  for (const [k, v] of Object.entries(type.authenticate.properties.headers || {})) {
    headers[k] = String(v).replace(/^=/, '').replace(/\{\{\$credentials\.(\w+)\}\}/g, (_, f) => values[f]);
  }
  return { ...options, headers };
}

/**
 * @param {object} params node parameters (same for every item unless a function)
 * @param {(opts) => {status:number, body:any}} respond
 */
function context(params, respond, { items = [{ json: {} }], continueOnFail = false } = {}) {
  const sent = [];
  return {
    sent,
    getInputData: () => items,
    getNode: () => ({ name: 'ArabyBot', type: 'n8n-nodes-arabybot.arabyBot' }),
    continueOnFail: () => continueOnFail,
    getNodeParameter(name, i, fallback) {
      const v = typeof params[name] === 'function' ? params[name](i) : params[name];
      if (v === undefined) {
        if (fallback !== undefined) return fallback;
        throw new Error('missing parameter ' + name);
      }
      return v;
    },
    helpers: {
      async httpRequestWithAuthentication(credName, options) {
        const final = await authenticate(credName, options);
        sent.push({ credName, ...final });
        const r = respond(final, sent.length);
        if (r instanceof Error) throw r;
        if (!final.ignoreHttpStatusErrors && (r.status < 200 || r.status >= 300)) throw new Error('HTTP ' + r.status);
        return final.returnFullResponse ? { statusCode: r.status, headers: {}, body: r.body } : r.body;
      },
    },
  };
}

module.exports = { context, CREDS };
