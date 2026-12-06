const sinon = require('sinon');
require('chai').should();

require('../../model/user');
require('../../model/form');
const formRoutes = require('../../routes/form');

const RECOGNIZED_TEXT_CONTROL =
  '<div class="control-group output-control-group"><div class="control-label"><span class="model-label">Operator name</span></div><div class="controls"><input type="text" disabled="disabled" name="existing" data-userkey="operator"/><span class="help-block"></span></div></div>';

function captureRoute(method, path) {
  let captured;
  const fakeApp = {
    get() {},
    post(p, ...handlers) {
      if (p === path) {
        captured = handlers;
      }
    },
    put() {},
    delete() {},
  };
  formRoutes(fakeApp);
  if (!captured) {
    throw new Error(`no ${method} ${path} route registered`);
  }
  return captured;
}

function makeRes() {
  return {
    status: sinon.stub().returnsThis(),
    send: sinon.stub().returnsThis(),
    json: sinon.stub().returnsThis(),
  };
}

describe('routes/form.js POST /forms/:id/paste-validate', function() {
  let handlers;
  let finalHandler;

  before(function() {
    handlers = captureRoute('post', '/forms/:id/paste-validate');
    finalHandler = handlers[handlers.length - 1];
  });

  it('wires the same permission/status chain as PUT /forms/:id/', function() {
    // auth.ensureAuthenticated, exist, canWriteMw, status, handler
    handlers.length.should.equal(5);
  });

  describe('permission and status gating (middleware run directly)', function() {
    it('rejects with 403 when the requester cannot write the form', function() {
      const canWriteMw = handlers[2];
      const req = {
        params: { id: 'x' },
        x: { status: 0, createdBy: 'someone-else' },
        session: { userid: 'me' },
      };
      const res = makeRes();
      const next = sinon.stub();
      canWriteMw(req, res, next);
      res.status.calledWith(403).should.be.true;
      next.called.should.be.false;
    });

    it('rejects when the form status is not draft', function() {
      const statusMw = handlers[3];
      const req = { params: { id: 'x' }, x: { status: 0.5 } };
      const res = makeRes();
      const next = sinon.stub();
      statusMw(req, res, next);
      res.status.calledWith(400).should.be.true;
      next.called.should.be.false;
    });
  });

  describe('the route handler itself', function() {
    it('responds 400 when html is missing', function() {
      const req = { body: {} };
      const res = makeRes();
      finalHandler(req, res);
      res.status.calledWith(400).should.be.true;
    });

    it('responds 400 when html is empty/whitespace-only', function() {
      const req = { body: { html: '   ' } };
      const res = makeRes();
      finalHandler(req, res);
      res.status.calledWith(400).should.be.true;
    });

    it('responds 400 when currentFormHtml is present but not a string', function() {
      const req = { body: { html: '<p>hi</p>', currentFormHtml: 42 } };
      const res = makeRes();
      finalHandler(req, res);
      res.status.calledWith(400).should.be.true;
    });

    it('responds 200 with findings and sanitizedHtml for a valid request', function() {
      const req = { body: { html: '<p>hello</p>' } };
      const res = makeRes();
      finalHandler(req, res);
      res.status.calledWith(200).should.be.true;
      const result = res.json.firstCall.args[0];
      result.should.have.property('findings');
      result.should.have.property('sanitizedHtml');
    });

    it('checks duplicate names against the posted currentFormHtml, not the database', function() {
      // There is no req[req.params.id] at all here — the route must never
      // touch it for this check, per research.md Decision 6.
      const req = {
        body: {
          html: RECOGNIZED_TEXT_CONTROL,
          currentFormHtml: RECOGNIZED_TEXT_CONTROL,
        },
      };
      const res = makeRes();
      finalHandler(req, res);
      const result = res.json.firstCall.args[0];
      result.findings.length.should.equal(1);
      result.findings[0].reasonCode.should.equal('duplicate-name');
    });
  });
});
