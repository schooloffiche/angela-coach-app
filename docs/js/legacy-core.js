(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else root.CoachLegacyCore = api;
})(typeof self !== 'undefined' ? self : this, function(){
  function todayStr(d){
    d = d || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth()+1).padStart(2,'0');
    const day = String(d.getDate()).padStart(2,'0');
    return `${y}-${m}-${day}`;
  }

  function parseDateStr(s){
    const [y,m,d] = s.split('-').map(Number);
    return new Date(y, m-1, d);
  }

  function yesterdayStr(dateStr){
    const d = parseDateStr(dateStr);
    d.setDate(d.getDate() - 1);
    return todayStr(d);
  }

  function notificationSlotKey(slot){
    return `${slot.time}\u0000${slot.type}`;
  }

  function normalizeNotificationSchedule(schedule, validTypes, limit){
    const allowed = validTypes ? new Set(validTypes) : null;
    const seen = new Set();
    const normalized = [];
    (Array.isArray(schedule) ? schedule : []).forEach((slot) => {
      if(!slot || typeof slot.time !== 'string' || typeof slot.type !== 'string') return;
      if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time)) return;
      if(allowed && !allowed.has(slot.type)) return;
      const clean = { time: slot.time, type: slot.type };
      const key = notificationSlotKey(clean);
      if(seen.has(key)) return;
      seen.add(key);
      normalized.push(clean);
    });
    return normalized.slice(0, limit || 7);
  }

  function getPushContent(payload){
    const source = (payload && (payload.data || payload.notification)) || {};
    return {
      title: source.title || '',
      body: source.body || '',
      eventId: source.eventId || '',
      url: source.url || './index.html'
    };
  }

  function calculateLegacyScore(data, context){
    if(!data) return { score:0, details:[], missed:[] };
    const ag = context.activeGoals;
    const weights = context.goalWeights;
    const activeKeys = Object.keys(weights).filter((k) => ag[k]);
    const totalW = activeKeys.reduce((s,k) => s + weights[k], 0) || 1;
    const scale = 10 / totalW;
    const wt = (k) => weights[k] * scale;
    let pts = 0;
    const details = [];
    const missed = [];

    if(ag.mobility){
      const w = wt('mobility');
      const perWeek = Math.min(7, Math.max(1, parseInt(ag.mobilityPerWeek) || 7));
      if(data.mobility === 'yes'){ pts+=w; details.push('Mobility ✅'); }
      else if(data.mobility === 'partial'){ pts+=w*0.5; missed.push(`Mobility: only partial (−${(w*0.5).toFixed(2)})`); }
      else if(perWeek < 7){
        const allowedMisses = 7 - perWeek;
        const missesThisWeek = context.mobilityMissesThisWeek();
        if(missesThisWeek <= allowedMisses){ pts+=w; details.push(`Mobility — within your ${perWeek}x/week plan ✅`); }
        else missed.push(`Mobility: not logged, over your ${perWeek}x/week plan (−${w.toFixed(2)})`);
      } else missed.push(`Mobility: not logged (−${w.toFixed(2)})`);
    }
    if(ag.alcohol){
      const w = wt('alcohol');
      if(data.alcohol === 'no'){ pts+=w; details.push('No alcohol ✅'); }
      else if(data.alcohol === 'yes'){ details.push('Had alcohol ❌'); missed.push(`Alcohol: had a drink (−${w.toFixed(2)})`); }
      else missed.push(`Alcohol: not logged (−${w.toFixed(2)})`);
    }
    if(ag.sugar){
      const w = wt('sugar');
      if(data.sugar === 'no'){ pts+=w; details.push('No sugar ✅'); }
      else if(data.sugar === 'yes') missed.push(`Sugar: had some (−${w.toFixed(2)})`);
      else missed.push(`Sugar: not logged (−${w.toFixed(2)})`);
    }
    if(ag.workout){
      const w = wt('workout');
      if(data.workout === 'full'){ pts+=w; details.push('Full workout ✅'); }
      else if(data.workout === 'partial'){ pts+=w*0.5; missed.push(`Workout: partial session (−${(w*0.5).toFixed(2)})`); }
      else if(data.workout === 'rest'){
        const restAllowance = Math.max(0, 7 - (parseInt(context.workoutDaysPerWeek)||4));
        const restCount = context.restDaysThisWeek();
        if(restCount <= restAllowance){ pts+=w; details.push('Planned rest day ✅'); }
        else { pts+=w*0.25; missed.push(`Workout: rest day beyond your planned days off (−${(w*0.75).toFixed(2)})`); }
      } else missed.push(`Workout: not logged (−${w.toFixed(2)})`);
    }
    if(ag.steps){
      const w = wt('steps');
      const steps = parseInt(data.stepsFinal) || 0;
      const goal = context.stepGoal;
      if(steps >= goal){ pts+=w; details.push('Step goal ✅'); }
      else if(steps >= goal*0.75){ pts+=w*0.5; missed.push(`Steps: ${steps.toLocaleString()} logged, needed ${goal.toLocaleString()} (−${(w*0.5).toFixed(2)})`); }
      else missed.push(steps ? `Steps: only ${steps.toLocaleString()} logged, needed ${goal.toLocaleString()} (−${w.toFixed(2)})` : `Steps: not logged (−${w.toFixed(2)})`);
    }
    if(ag.meals){
      const w = wt('meals');
      const per = w / 3;
      let mealCount = 0;
      if(data.breakfast === 'yes'){ pts+=per; mealCount++; } else missed.push(`Breakfast: not logged (−${per.toFixed(2)})`);
      if(data.lunch === 'yes'){ pts+=per; mealCount++; } else missed.push(`Lunch: not logged (−${per.toFixed(2)})`);
      if(data.dinner === 'yes'){ pts+=per; mealCount++; } else missed.push(`Dinner: not logged (−${per.toFixed(2)})`);
      if(mealCount === 3) details.push('All meals logged ✅');
    }
    if(ag.water){
      const w = wt('water');
      const water = parseInt(data.waterOz) || 0;
      if(water >= context.waterGoal){ pts+=w; details.push('Water goal ✅'); }
      else missed.push(`Water: ${water}oz logged, needed ${context.waterGoal}oz (−${w.toFixed(2)})`);
    }
    return { score: Math.min(10, Math.round(pts*10)/10), details, missed };
  }

  function countProgress(data, activeGoals, keyGate){
    const keys = Object.keys(keyGate).filter((k) => activeGoals[keyGate[k]]);
    const done = keys.filter((k) => data && data[k]).length;
    return { done, total: keys.length || 1 };
  }

  return { todayStr, parseDateStr, yesterdayStr, normalizeNotificationSchedule, getPushContent, calculateLegacyScore, countProgress };
});
