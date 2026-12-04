'use strict';

// A stand-in for the two error classes the nodes use; n8n provides the real package at run time.
class NodeApiError extends Error {
  constructor(node, errorResponse, options = {}) {
    super(options.message || (errorResponse && errorResponse.message) || 'API error');
    this.node = node;
    this.errorResponse = errorResponse;
    this.httpCode = options.httpCode;
    this.description = options.description;
    this.context = { itemIndex: options.itemIndex };
  }
}
class NodeOperationError extends Error {
  constructor(node, message, options = {}) {
    super(typeof message === 'string' ? message : message.message);
    this.node = node;
    this.context = { itemIndex: options.itemIndex };
  }
}
module.exports = { NodeApiError, NodeOperationError };
