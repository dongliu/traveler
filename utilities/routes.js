/**
 * Created by djarosz on 11/6/15.
 */
/**
 * The purpose of this file is to store all functions and utilities that are used by multiple routes.
 */
var config = require('../config/config.js');

var Traveler = require('../model/traveler').Traveler;
const TravelerData = require('../model/traveler').TravelerData;
const { Ncr } = require('../model/ncr');
var Binder = require('../model/binder').Binder;
var _ = require('lodash');
var cheer = require('cheerio');
const logger = require('../lib/loggers').getLogger();

const formStatusMap = require('../model/released-form').statusMap;

var TravelerError = require('../lib/error').TravelerError;
const { Write_active_travelers } = require('../lib/permission');

var devices = require('./devices/default.js');
// Override devices for a specific component system.
if (config.service.device_application === 'cdb') {
  devices = require('./devices/cdb.js');
}

function filterBody(strings, findAll) {
  return filterBodyWithOptional(strings, findAll, undefined);
}

function filterBodyWithOptional(requiredStrings, findAll, optionalStrings) {
  var strings = requiredStrings;
  if (optionalStrings !== undefined) {
    strings = requiredStrings.concat(optionalStrings);
  }

  return function(req, res, next) {
    var k;
    var foundCount = 0;
    for (k in req.body) {
      if (Object.hasOwn(req.body, k)) {
        var index = strings.indexOf(k);
        if (index !== -1) {
          foundCount = foundCount + 1;
        } else {
          req.body[k] = null;
        }
      }
    }
    if (!findAll && foundCount > 0) {
      next();
    } else if (findAll && foundCount >= requiredStrings.length) {
      next();
    } else {
      var error;
      if (findAll) {
        error = 'Cannot find all the required parameters: ' + strings;
      } else if (!findAll) {
        error = 'Cannot find any of the required parameters: ' + strings;
      }
      return res.send(500, error);
    }
  };
}
/**
 * @deprecated use hadPermission instead
 * @param {*} req
 * @param {*} role
 * @returns {Boolean}
 */
function checkUserRole(req, role) {
  if (
    req.res.locals.roles !== undefined &&
    req.res.locals.roles.indexOf(role) !== -1
  ) {
    return true;
  } else {
    return false;
  }
}

/**
 * check is a login user in the request has a specific permission
 * @param {*} req
 * @param {*} permission
 * @returns
 */
function hasPermission(req, permission) {
  if (req.res && req.res.locals && Array.isArray(req.res.locals.permissions)) {
    return req.res.locals.permissions.indexOf(permission) !== -1;
  }
  return false;
}

function getRenderObject(req, extraAttributes) {
  var renderObject = {
    prefix: req.proxied ? req.proxied_prefix : '',
    viewConfig: config.viewConfig,
    roles: req.res.locals.roles,
    helper: {
      upperCaseFirstLetter: function(text) {
        return text.charAt(0).toUpperCase() + text.slice(1);
      },
    },
  };
  if (extraAttributes !== undefined) {
    for (var key in extraAttributes) {
      renderObject[key] = extraAttributes[key];
    }
  }
  return renderObject;
}

function getDeviceValue(value) {
  return new Promise(function(resolve) {
    var deviceIndex = 0;
    processNextDevice();

    function processNextDevice() {
      if (value.length > deviceIndex) {
        devices.getDeviceValue(value[deviceIndex], function(curDeviceValue) {
          value[deviceIndex] = curDeviceValue;
          deviceIndex++;
          processNextDevice();
        });
      } else {
        resolve(value);
      }
    }
  });
}

function deviceRemovalAllowed() {
  return devices.devicesRemovalAllowed;
}

function addInputName(name, list) {
  if (list.indexOf(name) === -1) {
    list.push(name);
  }
}

const binderUtil = {
  createBinder: function(
    title,
    description,
    createdBy,
    newBinderResultCallback
  ) {
    var binderToCreate = {};
    binderToCreate.title = title;
    binderToCreate.description = description;
    binderToCreate.createdBy = createdBy;
    binderToCreate.createdOn = Date.now();
    new Binder(binderToCreate).save(newBinderResultCallback);
  },

  async deleteWork(binder, workId, userId, req, res) {
    try {
      const work = binder.works.id(workId);

      if (!work) {
        return res
          .status(404)
          .send('Work ' + req.params.wid + ' not found in the binder.');
      }
      // if this is a traveler, then update the inBinder field
      let travelerDoc;
      if (work.refType === 'traveler') {
        travelerDoc = await Traveler.findById(work._id).exec();
        travelerDoc.inBinder = false;
      }

      work.remove();
      binder.updatedBy = userId;
      binder.updatedOn = Date.now();

      const newBinder = await new Promise((resolve, reject) => {
        binder.updateProgress((err, newPackage) => {
          if (err) {
            reject(err);
          } else {
            resolve(newPackage);
          }
        });
      });
      if (travelerDoc) {
        await travelerDoc.save();
      }
      return res.json(newBinder);
    } catch (error) {
      logger.error(error);
      return res.status(500).send(error.message);
    }
  },
  addWork(binder, userId, req, res) {
    const { ids, type } = req.body;
    if (!(ids instanceof Array)) {
      return res.send(400, 'ids must be an array');
    }
    if (ids.length === 0) {
      return res.send(204);
    }
    let model;
    if (type === 'traveler') {
      model = Traveler;
    } else if (type === 'binder') {
      model = Binder;
    } else {
      return res.send(400, `cannot handle ${type}`);
    }

    const { works } = binder;
    const added = [];

    model
      .find({
        _id: {
          $in: ids,
        },
      })
      .exec(function(err, items) {
        if (err) {
          console.error(err);
          return res.send(500, err.message);
        }

        if (items.length === 0) {
          return res.status(400).send('nothing to be added');
        }

        items.forEach(function(item) {
          if (type === 'binder') {
            // skip the binder to be added into itself
            if (item.id === binder.id) {
              logger.warn(`binder ${item.id} cannot be added into itself`);
              return;
            }
            // skip the binder if it contains other binders already
            for (let i = 0; i < item.works.length; i += 1) {
              if (item.works[i].refType === 'binder') {
                logger.warn(`binder ${item.id} contains other binder`);
                return;
              }
            }
          }
          let newWork;
          if (!works.id(item._id)) {
            newWork = {
              _id: item._id,
              refType: type,
              createdOn: item.createdOn,
              addedOn: Date.now(),
              addedBy: userId,
              status: item.status || 0,
              value: item.value || 10,
            };
            works.push(newWork);
            added.push(item.id);
            binder.updateWorkProgress(item);
          }
        });

        if (added.length === 0) {
          return res.send(400, 'no new item added');
        }

        binder.updatedOn = Date.now();
        binder.updatedBy = userId;
        // update the totalValue, finishedValue, and finishedValue
        return binder.updateProgress(function(saveErr, newBinder) {
          if (saveErr) {
            logger.error(saveErr);
            return res.send(500, saveErr.message);
          }
          return res.json(200, newBinder);
        });
      });
  },
};

function addDiscrepancy(discrepancy, traveler) {
  // migrate traveler without discrepancyForms
  if (!traveler.discrepancyForms) {
    traveler.discrepancyForms = [];
  }
  traveler.discrepancyForms.push(discrepancy);
  // set reference for compatibility, discrepancy._id is the same as the discrepancy form id
  traveler.discrepancyForms[0].reference = discrepancy._id;
  traveler.activeDiscrepancyForm = traveler.discrepancyForms[0]._id;
  traveler.referenceDiscrepancyForm = discrepancy._id;
}

function addBase(base, traveler) {
  traveler.forms.push(base);
  // set reference for compatibility, base._id is the same as the base form id
  traveler.forms[0].reference = base._id;
  traveler.activeForm = traveler.forms[0]._id;
  traveler.mapping = base.mapping;
  traveler.labels = base.labels;
  traveler.types = base.types;
  traveler.totalInput = _.size(base.labels);
}
var traveler = {
  /**
   * get the map of input name -> label in the form
   * @param  {String} html form html
   * @return {Object}     the map of input name -> label
   */
  inputLabels: function(html) {
    var $ = cheer.load(html);
    var inputs = $('input, textarea');
    var lastInputName = '';
    var i;
    var input;
    var inputName = '';
    var label = '';
    var map = {};
    for (i = 0; i < inputs.length; i += 1) {
      input = $(inputs[i]);
      inputName = input.attr('name');
      label = input
        .closest('.control-group')
        .children('.control-label')
        .children('span')
        .text();
      if (inputName) {
        inputName = inputName.trim();
      }
      if (label) {
        label = label.trim();
      }
      if (!inputName) {
        continue;
      }
      if (lastInputName !== inputName) {
        map[inputName] = label;
      }
      lastInputName = inputName;
    }
    return map;
  },
  /**
   * The labels (input name -> label) of the traveler's active form — the
   * definitive list of "the inputs of this form". A traveler with one form
   * uses it, otherwise the form whose id is `activeForm`. When the form has no
   * stored labels they are extracted from its html and, as `resetTouched` has
   * always done, kept on the form.
   * @param  {Traveler} doc the traveler document
   * @return {Object}       the map of input name -> label, {} if there is no
   *                        active form
   */
  /**
   * How many inputs count as finished: those with a submitted value, except
   * any that has an open NCR (spec 124). `touchedInputs` itself keeps meaning
   * "has a submitted value" — the "Initiate NCR" action depends on that.
   * @param  {Array<String>}       touchedInputs   names with a submitted value
   * @param  {Array|Set<String>}   openInputNames  names with a linked NCR that
   *                                               is not Closed
   * @return {Number}
   */
  finishedCount: function(touchedInputs, openInputNames) {
    var open = new Set(openInputNames || []);
    return (touchedInputs || []).filter(function(name) {
      return !open.has(name);
    }).length;
  },
  /**
   * Whether a saved input value counts as no value (spec 125): null, undefined,
   * a blank or whitespace-only string, an empty array (a checkbox set with nothing
   * ticked), or false (a single checkbox that is not ticked). 0 is a value.
   * @param  {*} value the stored value of a TravelerData entry
   * @return {Boolean}
   */
  valueIsEmpty: function(value) {
    if (value === null || value === undefined || value === false) {
      return true;
    }
    if (typeof value === 'string') {
      return value.trim() === '';
    }
    return Array.isArray(value) && value.length === 0;
  },
  /**
   * The current entry of each input: the most recent TravelerData entry for its
   * name. Every save appends an entry (POST /travelers/:id/data/), so the latest
   * one is the value the user sees.
   * @param  {Array<{name, value, inputOn}>} dataRows
   * @return {Map<String, {value, inputOn}>}
   */
  currentValues: function(dataRows) {
    var latest = new Map();
    (dataRows || []).forEach(function(row) {
      var time = row.inputOn ? new Date(row.inputOn).getTime() : 0;
      var prev = latest.get(row.name);
      if (!prev || time >= prev.time) {
        latest.set(row.name, { value: row.value, inputOn: row.inputOn, time: time });
      }
    });
    return latest;
  },
  /**
   * The inputs that have no value yet: no entry, or a current entry that is
   * empty. Listed in the order of `labels`.
   * @param  {Object}              labels   input name -> label, the counted inputs
   * @param  {Array<{name, value, inputOn}>} dataRows the traveler's TravelerData
   * @return {Array<{name: String, label: String}>}
   */
  missingInputs: function(labels, dataRows) {
    var current = traveler.currentValues(dataRows);
    return Object.keys(labels || {})
      .filter(function(name) {
        return !current.has(name) || traveler.valueIsEmpty(current.get(name).value);
      })
      .map(function(name) {
        return { name: name, label: labels[name] };
      });
  },
  activeFormLabels: function(doc) {
    var activeForm;
    if (doc.forms.length === 1) {
      activeForm = doc.forms[0];
    } else if (typeof doc.forms.id === 'function') {
      activeForm = doc.forms.id(doc.activeForm);
    } else {
      activeForm = doc.forms.find(function(f) {
        return String(f._id) === String(doc.activeForm);
      });
    }
    if (!activeForm) {
      return {};
    }
    if (!(activeForm.labels && _.size(activeForm.labels) > 0)) {
      activeForm.labels = traveler.inputLabels(activeForm.html);
    }
    return activeForm.labels;
  },
  createTraveler: function(form, title, userId, devices, newTravelerCallBack) {
    if (
      form.formType &&
      form.formType !== 'normal' &&
      form.formType !== 'normal_discrepancy'
    ) {
      return newTravelerCallBack(
        new TravelerError(
          `cannot create a traveler from ${form.id} of non normal type`,
          400
        )
      );
    }

    if (formStatusMap['' + form.status] !== 'released') {
      return newTravelerCallBack(
        new TravelerError(
          `cannot create a traveler from a non-released form ${form.id}`,
          400
        )
      );
    }

    var traveler = new Traveler({
      title: title,
      description: '',
      devices: devices,
      tags: form.tags,
      status: 0,
      createdBy: userId,
      createdOn: Date.now(),
      sharedWith: [],
      referenceReleasedForm: form._id,
      referenceReleasedFormVer: form.ver,
      documentNumber: form.documentNumber,
      forms: [],
      data: [],
      comments: [],
      finishedInput: 0,
      touchedInputs: [],
    });

    // for old forms without lables
    // if (!(_.isObject(form.base.labels) && _.size(form.base.labels) > 0)) {
    //   form.base.labels = this.inputLabels(form.base.html);
    // }
    addBase(form.base, traveler);
    if (form.discrepancy) {
      addDiscrepancy(form.discrepancy, traveler);
    }
    traveler.save(newTravelerCallBack);
  },
  changeArchivedState: function(traveler, archived) {
    traveler.archived = archived;

    if (traveler.archived) {
      traveler.archivedOn = Date.now();
    }
  },
  updateTravelerStatus: function(
    req,
    res,
    travelerDoc,
    status,
    isSession,
    onSuccess
  ) {
    if (isSession) {
      if (status === 1.5) {
        if (!traveler.canWriteActive(req, travelerDoc)) {
          return res.send(
            403,
            'You are not authorized to access this resource'
          );
        }
      } else {
        if (travelerDoc.createdBy !== req.session.userid) {
          return res.send(
            403,
            'You are not authorized to access this resource'
          );
        }
      }
    }

    if (travelerDoc.status == status) {
      // Nothing to update
      onSuccess();
    } else {
      switch (status) {
        case 1:
          if ([0, 1.5, 3].indexOf(travelerDoc.status) !== -1) {
            // sent back to active after a rejected submission: unlock
            // inputs already saved during that attempt
            if (travelerDoc.status === 1.5) {
              travelerDoc.revisionRequested = true;
            }
            travelerDoc.status = status;
          } else {
            return res.send(
              400,
              'cannot start to work from the current status'
            );
          }
          break;
        case 1.5:
          if ([1].indexOf(travelerDoc.status) !== -1) {
            travelerDoc.status = status;
            travelerDoc.revisionRequested = false;
          } else {
            return res.send(400, 'cannot complete from the current status');
          }
          break;
        case 2:
          if ([1, 1.5].indexOf(travelerDoc.status) !== -1) {
            travelerDoc.status = 2;
          } else {
            return res.send(400, 'cannot complete from the current status');
          }
          break;
        case 3:
          if ([1].indexOf(travelerDoc.status) !== -1) {
            travelerDoc.status = 3;
          } else {
            return res.send(400, 'cannot freeze from the current status');
          }
      }
      onSuccess();
    }
  },
  canWriteActive: function(req, travelerDoc) {
    if (traveler.canWrite(req, travelerDoc)) {
      return true;
    } else if (hasPermission(req, Write_active_travelers)) {
      return true;
    }
    return false;
  },
  canWrite: function(req, travelerDoc) {
    if (req.session == undefined) {
      return false;
    }

    if (travelerDoc.createdBy === req.session.userid) {
      return true;
    }
    if (
      travelerDoc.sharedWith &&
      travelerDoc.sharedWith.id(req.session.userid) &&
      travelerDoc.sharedWith.id(req.session.userid).access === 1
    ) {
      return true;
    }
    var i;
    if (travelerDoc.sharedGroup) {
      for (i = 0; i < req.session.memberOf.length; i += 1) {
        if (
          travelerDoc.sharedGroup.id(req.session.memberOf[i]) &&
          travelerDoc.sharedGroup.id(req.session.memberOf[i]).access === 1
        ) {
          return true;
        }
      }
    }
    return false;
  },
  resetTouched: function(doc, cb) {
    TravelerData.find(
      {
        _id: {
          $in: doc.data,
        },
      },
      'name value inputOn'
    ).exec(function(dataErr, data) {
      if (dataErr) {
        logger.error(dataErr);
        return cb(dataErr);
      }
      // An input that has an open NCR is not finished (spec 124), so the finished
      // figure is the touched inputs minus those. Fetched before anything on the
      // document is changed, so a failure here leaves it untouched.
      Ncr.distinct('traveler_link.input_name', {
        'traveler_link.traveler_id': doc._id,
        'traveler_link.initiated_from_traveler': true,
        status: { $ne: 'Closed' },
      }).exec(function(ncrErr, openInputNames) {
        if (ncrErr) {
          logger.error(ncrErr);
          return cb(ncrErr);
        }
        // reset the touched input name list and the finished input number
        logger.info('reset the touched inputs for traveler ' + doc._id);
        var labels = traveler.activeFormLabels(doc);
        // empty the current touched input list
        doc.touchedInputs = [];
        // Only an input whose current value is not empty is touched: a blank save
        // is not a submitted value (spec 125), so it is neither finished nor
        // accepted by the submission gate.
        traveler.currentValues(data).forEach(function(entry, name) {
          // check if the data is for the active form
          if (Object.hasOwn(labels, name) && !traveler.valueIsEmpty(entry.value)) {
            addInputName(name, doc.touchedInputs);
          }
        });
        // finished input
        doc.finishedInput = traveler.finishedCount(
          doc.touchedInputs,
          openInputNames
        );
        cb();
      });
    });
  },
};

module.exports = {
  filterBody: filterBody,
  filterBodyWithOptional: filterBodyWithOptional,
  checkUserRole: checkUserRole,
  hasPermission: hasPermission,
  getRenderObject: getRenderObject,
  getDeviceValue: getDeviceValue,
  deviceRemovalAllowed: deviceRemovalAllowed,
  traveler: traveler,
  binder: binderUtil,
};
