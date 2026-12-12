/*jslint es5: true*/

var mongoose = require('mongoose');
var appConfig = require('../config/config').app;
var Schema = mongoose.Schema;
var ObjectId = Schema.Types.ObjectId;

var share = require('./share.js');
var DataError = require('../lib/error').DataError;

require('./binder');
var Binder = mongoose.model('Binder');

const logger = require('../lib/loggers').getLogger();

const { addReview } = require('./review');
const { addVersion } = require('./history.js');

/**
 * A form can become active, inactive, and reactive. The form's activated date
 *   and the form's updated data can tell if the form has been updated since
 *   it is used by the traveler.
 * activatedOn: the dates when this form starts to be active
 * alias : a name for convenience to distinguish forms.
 * mapping : user-key -> name
 * labels: name -> label
 * types: name -> input types
 * inputs : list of input names in the form
 * Mapping and inputs are decided by the form snapshot when a traveler is
 * created from it. They are within form because they will be never changed once
 * created.
 */

var form = new Schema({
  html: String,
  mapping: Schema.Types.Mixed,
  labels: Schema.Types.Mixed,
  // list of input names in the current active form
  // do not need this because of labels
  // inputs: [String],
  activatedOn: [Date],
  reference: ObjectId,
  _v: Number,
  alias: String,
});

var user = new Schema({
  _id: String,
  username: String,
});

var logData = new Schema({
  name: String,
  value: Schema.Types.Mixed,
  file: {
    path: String,
    encoding: String,
    mimetype: String,
  },
});

// a log is an array of log data collected in a form.
// the data is submitted in one request, which is different from traveler data.
var log = new Schema({
  referenceForm: { type: ObjectId, ref: 'Form' },
  records: [logData],
  inputBy: String,
  inputOn: Date,
});

/**
 * status := 0 // new
 *         | 1 // active
 *         | 1.5 // complete request
 *         | 2 // completed
 *         | 3 // frozen
 *         | 4 // archived
 */

const statusMap = {
  '0': 'initialized',
  '1': 'active',
  '1.5': 'submitted for completion',
  '2': 'completed',
  '3': 'frozen',
  '4': 'archived',
};

var stateTransition = [
  {
    from: 0,
    to: [1, 4],
  },
  {
    from: 1,
    to: [1.5, 3, 4],
  },
  {
    from: 1.5,
    to: [1, 2],
  },
  {
    from: 2,
    to: [4, 1],
  },
  {
    from: 3,
    to: [1],
  },
];

/**
 * publicAccess := 0 // for read or
 *               | 1 // for write or
 *               | -1 // no access
 */

var traveler = new Schema({
  title: String,
  description: String,
  devices: [String],
  locations: [String],
  manPower: [user],
  status: {
    type: Number,
    default: 0,
  },
  createdBy: { type: String, ref: 'User' },
  createdOn: Date,
  clonedBy: { type: String, ref: 'User' },
  clonedFrom: ObjectId,
  updatedBy: { type: String, ref: 'User' },
  updatedOn: Date,
  archivedBy: { type: String, ref: 'User' },
  archivedOn: Date,
  // the status the traveler held immediately before being archived (0, 1,
  // or 2 -- the only statuses status 4 is reachable from); absent means no
  // prior status was recorded (never archived, or archived before this
  // field existed)
  statusBeforeArchive: { type: Number },
  // true once a submitted (1.5) or completed (2) traveler is sent back to
  // active (1) for more work -- by a review rejection or an explicit status
  // change -- so inputs that already hold a saved value from that attempt
  // are editable again instead of staying locked forever (spec 125's
  // one-shot lock otherwise leaves every input stuck once all of them have
  // values). Cleared the next time the traveler is submitted (1 -> 1.5).
  revisionRequested: { type: Boolean, default: false },
  owner: String,
  tags: [String],
  transferredOn: Date,
  deadline: Date,
  publicAccess: {
    type: Number,
    default: appConfig.default_traveler_public_access,
  },
  sharedWith: [share.user],
  sharedGroup: [share.group],
  // global object id of the active form
  referenceForm: ObjectId,
  // global object if of the discrepancy form
  referenceDiscrepancyForm: ObjectId,
  referenceReleasedForm: { type: ObjectId, ref: 'ReleasedForm' },
  referenceReleasedFormVer: String,
  documentNumber: { type: String, trim: true },
  forms: [form],
  discrepancyForms: [form],
  mapping: Schema.Types.Mixed,
  labels: Schema.Types.Mixed,
  types: Schema.Types.Mixed,
  // local id of active form in forms
  activeForm: String,
  // local id of the active discrepancy form in discrepancyForms
  activeDiscrepancyForm: String,
  // array of logs
  discrepancyLogs: [{ type: ObjectId, ref: 'Log' }],
  data: [ObjectId],
  notes: [ObjectId],
  // decided by the active form input list
  // update with active form
  totalInput: {
    type: Number,
    default: 0,
    min: 0,
  },
  // decided by the touched inputs
  // keep for compatibility with previous versions
  finishedInput: {
    type: Number,
    default: 0,
    min: 0,
  },
  // list of inputs that have been touched according to the active form
  // update with traveler data and active form
  touchedInputs: [String],
  archived: {
    type: Boolean,
    default: false,
  },
  dwr: Schema.Types.String,
});

// support the review process of traveler
traveler.plugin(addReview);

// add version for review
traveler.plugin(addVersion, {});

/**
 * Clean up traveler data and notes, and then remove the traveler itself
 * @returns Promise
 */
traveler.methods.clean = async function() {
  const doc = this;
  try {
    // remove the traveler data related to that traveler
    await mongoose
      .model('TravelerData')
      .deleteMany({
        traveler: doc._id,
      })
      .exec();
    // remove the traveler notes related to that traveler
    await mongoose
      .model('TravelerNote')
      .deleteMany({
        traveler: doc._id,
      })
      .exec();
    // remove the traveler
    await doc.remove();
  } catch (error) {
    logger.error(`clean traveler error: ${error}`);
    throw error;
  }
};

/**
 * update the progress of binders that include this traveler document
 * @param  {Traveler} travelerDoc the traveler document
 * @return {undefined}
 */
function updateBinderProgress(travelerDoc) {
  Binder.find({
    status: {
      $ne: 3,
    },
    works: {
      $elemMatch: {
        _id: travelerDoc._id,
      },
    },
  }).exec(function(err, binders) {
    if (err) {
      return console.error(
        'cannot find binders for traveler ' +
          travelerDoc._id +
          ', error: ' +
          err.message
      );
    }
    binders.forEach(function(binder) {
      binder.updateWorkProgress(travelerDoc);
      binder.updateProgress();
    });
  });
}

traveler.pre('save', function(next) {
  var modifiedPaths = this.modifiedPaths();
  // keep it so that we can refer at post save
  this.wasModifiedPaths = modifiedPaths;
  next();
});

traveler.post('save', function(obj) {
  var modifiedPaths = this.wasModifiedPaths;
  if (
    modifiedPaths.indexOf('totalInput') !== -1 ||
    modifiedPaths.indexOf('finishedInput') !== -1 ||
    modifiedPaths.indexOf('status') !== -1
  ) {
    updateBinderProgress(obj);
  }
});

/**
 * type := 'file'
 *       | 'text'
 *       | 'textarea'
 *       | 'number'
 */

var travelerData = new Schema({
  traveler: ObjectId,
  name: String,
  value: Schema.Types.Mixed,
  file: {
    path: String,
    encoding: String,
    mimetype: String,
  },
  inputType: String,
  inputBy: String,
  inputOn: Date,
});

travelerData.pre('save', function validateNumber(next) {
  if (this.inputType === 'number') {
    if (typeof this.value !== this.inputType) {
      return next(
        new DataError('value "' + this.value + '" is not a number', 400)
      );
    }
  }
  next();
});

var travelerNote = new Schema({
  traveler: ObjectId,
  name: String,
  value: String,
  inputBy: String,
  updatedBy: String,
  inputOn: Date,
  updatedOn: Date,
});

/**
 * The PDF record of a closed NCR that was raised against one of the traveler's
 * inputs (spec 124). It lives on the traveler side, in its own collection:
 *  - not as a TravelerData row, which IS the input's value — it would overwrite
 *    it and make an unfilled input look finished;
 *  - not on the NCR, whose attachments are deleted with it — the record must
 *    survive the NCR being deleted (FR-028);
 *  - not as an array on the traveler, which collides with concurrent per-field
 *    saves and re-fires the binder hook.
 * `ncr_id` and `ncr_number` are stored by value so the record stands alone.
 * The unique (traveler, ncr_id) index makes attaching idempotent.
 */
var travelerNcrPdf = new Schema({
  traveler: { type: ObjectId, required: true, index: true },
  input_name: String,
  ncr_id: { type: ObjectId, required: true },
  ncr_number: String,
  // shown to users, e.g. NCR-2026-0007.pdf
  file_name: String,
  file: {
    // server-generated name under the upload path, never user supplied
    path: String,
    mimetype: { type: String, default: 'application/pdf' },
    size: Number,
  },
  generatedOn: Date,
  // the id of the user who closed the NCR
  generatedBy: String,
});
travelerNcrPdf.index({ traveler: 1, ncr_id: 1 }, { unique: true });

var Traveler = mongoose.model('Traveler', traveler);
var TravelerData = mongoose.model('TravelerData', travelerData);
var TravelerNote = mongoose.model('TravelerNote', travelerNote);
var TravelerNcrPdf = mongoose.model('TravelerNcrPdf', travelerNcrPdf);
var Log = mongoose.model('Log', log);

module.exports = {
  Traveler: Traveler,
  TravelerData: TravelerData,
  TravelerNote: TravelerNote,
  TravelerNcrPdf: TravelerNcrPdf,
  Log: Log,
  statusMap: statusMap,
  stateTransition: stateTransition,
};
