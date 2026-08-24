(function(root,factory){const api=factory(typeof require==='function'?require('./routines'):root.CoachV2Routines);if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2Firestore=api;})(typeof self!=='undefined'?self:this,function(Routines){
  'use strict';
  function failure(code,message,details){const error=new Error(message);error.code=code;error.details=details||{};return error;}
  function assertTestFlag(flag,uid){if(!flag||flag.habitEngineV2!==true||flag.migrationState!=='test')throw failure('v2_not_enabled_for_test_user','V2 writes require habitEngineV2=true and migrationState=test',{uid});return flag;}
  function sameSnapshot(a,b){const fields=['opportunityId','habitId','membershipId','sprintId','localDate','effectiveTimezone','sourceRoutineId','availableFrom','scheduledStart','targetTime','scheduledEnd','ruleSnapshot','scheduleSnapshot'];return JSON.stringify(fields.map((k)=>a&&a[k]))===JSON.stringify(fields.map((k)=>b&&b[k]));}
  function repository(db,uid){
    if(!db||!uid)throw new TypeError('db and uid are required');const user=db.collection('users').doc(uid);
    const collections={habitDefinitions:user.collection('habitDefinitions'),sprints:user.collection('sprints'),opportunities:user.collection('opportunities'),days:user.collection('days'),habitStats:user.collection('habitStats'),routines:user.collection('routines')};
    function create(collection,id,data){if(!id)throw new TypeError('document id required');const ref=collections[collection].doc(id);return db.runTransaction(async(transaction)=>{const snap=await transaction.get(ref);if(snap.exists)throw failure('document_conflict','Document already exists',{path:ref.path});transaction.set(ref,data);return data;});}
    async function requireTestFlag(transaction){const snap=await transaction.get(user.collection('meta').doc('v2'));return assertTestFlag(snap.exists?snap.data():{},uid);}
    return {
      refs:collections,
      featureFlagRef:user.collection('meta').doc('v2'),stateRef:user.collection('state').doc('current'),
      sprintHabits:(sprintId)=>collections.sprints.doc(sprintId).collection('habits'),sprintChanges:(sprintId)=>collections.sprints.doc(sprintId).collection('changes'),dayRevisions:(date)=>collections.days.doc(date).collection('revisions'),
      createHabitDefinition:(data)=>create('habitDefinitions',data.habitId,data),createSprint:(sprintId,data)=>collections.sprints.doc(sprintId).create(data),
      createMembership:(sprintId,data)=>collections.sprints.doc(sprintId).collection('habits').doc(data.membershipId).create(data),
      recordSprintChange:(sprintId,changeId,data)=>collections.sprints.doc(sprintId).collection('changes').doc(changeId).create(data),
      createOpportunity:(data)=>create('opportunities',data.opportunityId,data),createRoutine:(data)=>create('routines',data.routineId,data),
      saveOpenDay:(data)=>collections.days.doc(data.localDate).set(data,{merge:true}),
      closeDay:(data)=>db.runTransaction(async(transaction)=>{const ref=collections.days.doc(data.localDate);const snap=await transaction.get(ref);if(snap.exists&&snap.data().state==='closed')return snap.data();if(snap.exists)transaction.update(ref,data);else transaction.set(ref,data);return data;}),
      addDayRevision:(date,data)=>collections.days.doc(date).collection('revisions').doc(data.revisionId).create(data),
      setFeatureFlag:(enabled,migrationState,serverTimestamp)=>user.collection('meta').doc('v2').set({schemaVersion:2,habitEngineV2:enabled===true,migrationState:migrationState||(enabled?'test':'legacy'),updatedAt:serverTimestamp},{merge:true}),
      persistMaterialization:(plan)=>db.runTransaction(async(transaction)=>{
        await requireTestFlag(transaction);const refs=(plan.opportunities||[]).map((opportunity)=>({opportunity,ref:collections.opportunities.doc(opportunity.opportunityId)}));
        const snapshots=[];for(const item of refs)snapshots.push(await transaction.get(item.ref));
        const created=[],existing=[],conflicts=[];refs.forEach((item,index)=>{const snap=snapshots[index];if(!snap.exists){transaction.set(item.ref,item.opportunity);created.push(item.opportunity.opportunityId);}else if(sameSnapshot(snap.data(),item.opportunity))existing.push(item.opportunity.opportunityId);else conflicts.push({opportunityId:item.opportunity.opportunityId,code:'immutable_snapshot_conflict'});});
        return {created,existing,conflicts};
      }),
      createTemporaryRoutineSafely:async(data)=>{const flagSnap=await user.collection('meta').doc('v2').get();assertTestFlag(flagSnap.exists?flagSnap.data():{},uid);const snapshot=await collections.routines.where('status','==','active').get();const existing=[];snapshot.forEach((doc)=>existing.push(doc.data()));Routines.assertNoActiveOverlap(data,existing);return create('routines',data.routineId,data);},
      rescheduleSafely:(originalId,originalUpdate,replacement)=>db.runTransaction(async(transaction)=>{await requireTestFlag(transaction);const oldRef=collections.opportunities.doc(originalId),newRef=collections.opportunities.doc(replacement.opportunityId);const oldSnap=await transaction.get(oldRef),newSnap=await transaction.get(newRef);if(!oldSnap.exists)throw failure('source_opportunity_missing','Source opportunity does not exist',{originalId});if(newSnap.exists)throw failure('replacement_opportunity_conflict','Replacement opportunity already exists',{opportunityId:replacement.opportunityId});transaction.update(oldRef,originalUpdate);transaction.set(newRef,replacement);return {originalId,replacementId:replacement.opportunityId};})
    };
  }
  return {failure,assertTestFlag,sameSnapshot,repository};
});
