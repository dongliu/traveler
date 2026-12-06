const sinon = require('sinon');
require('chai').should();

require('../../model/user');
require('../../model/form');
const formRoutes = require('../../routes/form');

const DUPLICATE_HTML =
  '<div class="control-group output-control-group"><div class="control-label"><span class="model-label">A</span></div><div class="controls"><input type="text" name="dup" data-userkey="a"/></div></div><div class="control-group output-control-group"><div class="control-label"><span class="model-label">B</span></div><div class="controls"><input type="text" name="dup" data-userkey="b"/></div></div>';

function captureRoute(path) {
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
    throw new Error(`no POST ${path} route registered`);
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

describe('routes/form.js POST /forms/:id/validate-current', function() {
  let handlers;
  let finalHandler;

  before(function() {
    handlers = captureRoute('/forms/:id/validate-current');
    finalHandler = handlers[handlers.length - 1];
  });

  it('wires the same permission/status chain as PUT /forms/:id/', function() {
    handlers.length.should.equal(5);
  });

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
    const req = { params: { id: 'x' }, x: { status: 1 } };
    const res = makeRes();
    const next = sinon.stub();
    statusMw(req, res, next);
    res.status.calledWith(400).should.be.true;
    next.called.should.be.false;
  });

  it('responds 400 when currentFormHtml is missing', function() {
    const req = { body: {} };
    const res = makeRes();
    finalHandler(req, res);
    res.status.calledWith(400).should.be.true;
  });

  it('responds 200 with no findings when currentFormHtml is empty (a brand-new, unsaved form)', function() {
    const req = { body: { currentFormHtml: '' } };
    const res = makeRes();
    finalHandler(req, res);
    res.status.calledWith(200).should.be.true;
    const result = res.json.firstCall.args[0];
    result.findings.should.deep.equal([]);
  });

  it('responds 200 with no findings when currentFormHtml is whitespace-only', function() {
    const req = { body: { currentFormHtml: '   ' } };
    const res = makeRes();
    finalHandler(req, res);
    res.status.calledWith(200).should.be.true;
    const result = res.json.firstCall.args[0];
    result.findings.should.deep.equal([]);
  });

  it('responds 200 with findings for a valid request, never touching Form.html', function() {
    const req = { body: { currentFormHtml: DUPLICATE_HTML } };
    const res = makeRes();
    finalHandler(req, res);
    res.status.calledWith(200).should.be.true;
    const result = res.json.firstCall.args[0];
    result.should.have.property('findings');
    result.should.not.have.property('sanitizedHtml');
    result.findings.length.should.equal(2);
    result.findings[0].reasonCode.should.equal('duplicate-name');
  });
});
