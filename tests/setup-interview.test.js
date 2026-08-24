'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Setup=require('../docs/js/v2/setup-interview');

test('Strength and Cardio remain independent conditional interview steps',()=>{let d=Setup.blank();d.answers.habits=['strength','cardio','water'];assert.deepEqual(Setup.activeSteps(d),['habits','strength','cardio','core_habits','routine','review']);d.answers.habits=['cardio','water'];assert.deepEqual(Setup.activeSteps(d),['habits','cardio','core_habits','routine','review']);assert.equal(Setup.summary('strength',{timesPerWeek:3,preferredTime:'morning'}),'3×/week · morning');assert.equal(Setup.summary('cardio',{timesPerWeek:5,preferredTime:'evening'}),'5×/week · evening');});

test('answer, skip, back, and normalized resume preserve draft state',()=>{let d=Setup.blank();d=Setup.applyAnswer(d,'habits',['strength','cardio'],false);assert.equal(d.currentStep,'strength');d=Setup.applyAnswer(d,'strength',{timesPerWeek:3,preferredTime:'morning'},false);assert.equal(d.currentStep,'cardio');d=Setup.applyAnswer(d,'cardio',null,true);assert.equal(d.currentStep,'core_habits');assert.deepEqual(d.skipped,['cardio']);d=Setup.move(d,-1);assert.equal(d.currentStep,'cardio');const resumed=Setup.normalize(JSON.parse(JSON.stringify(d)));assert.equal(resumed.currentStep,'cardio');assert.equal(resumed.answers.strength.timesPerWeek,3);});

test('normalization excludes server timestamps and unknown persisted fields from editable state',()=>{const d=Setup.normalize({schemaVersion:2,draftId:'v2',status:'in_progress',currentStep:'strength',answers:{habits:['strength']},skipped:[],createdAt:{seconds:1,nanoseconds:0},updatedAt:{seconds:2,nanoseconds:0},sprintId:'must-not-copy'});assert.deepEqual(Object.keys(d).sort(),['answers','currentStep','draftId','schemaVersion','skipped','status'].sort());assert.equal(d.currentStep,'strength');assert.equal(d.createdAt,undefined);assert.equal(d.sprintId,undefined);});

test('Core Habit selection is limited to two selected habits',()=>{const d=Setup.blank();d.answers.habits=['strength','cardio','water'];assert.equal(Setup.validate('core_habits',['strength','water'],d),null);assert.match(Setup.validate('core_habits',['strength','water','cardio'],d),/no more than two/i);assert.match(Setup.validate('core_habits',['journaling'],d),/already selected/i);});

test('review-ready draft has no plan creation or callable write path',()=>{let d=Setup.blank();d.answers.habits=['strength'];d.currentStep='routine';d=Setup.applyAnswer(d,'routine',{wakeTime:'06:30',bedTime:'22:00',weekendsDiffer:'yes'},false);assert.equal(d.currentStep,'review');assert.equal(d.status,'ready_for_review');const source=fs.readFileSync(require.resolve('../docs/js/v2/setup-interview'),'utf8');assert.doesNotMatch(source,/collection\(['"](?:sprints|habitDefinitions|routines|opportunities)['"]\)|v2MaterializeHorizon|v2CloseDay|v2CreateSetupSprint|create-sprint/);});
