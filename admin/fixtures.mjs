export const fixtures = {
  overview:{basis:'Fictional demonstration',measures:[
    {label:'Registered clinicians',value:128},{label:'Active this month',value:76},
    {label:'Paying subscriptions',value:42},{label:'Trials',value:19},
    {label:'Waiting list',value:311},{label:'Open operational reviews',value:2},
  ]},
  accounts:[
    {id:'account-001',name:'Morgan Ellis',email:'morgan@example.invalid',role:'Dentist',state:'Active',verified:true,plan:'Premium',practices:2},
    {id:'account-002',name:'Jamie Reed',email:'jamie@example.invalid',role:'Therapist',state:'Invited',verified:false,plan:'Free',practices:0},
  ],
  finance:[
    {id:'fin-01',period:'2026-12',metric:'Monthly recurring revenue',value:'£2,100',basis:'Simulated posted'},
    {id:'fin-02',period:'2026-12',metric:'Supplier expenditure',value:'£120',basis:'Simulated estimate'},
    {id:'fin-03',period:'2026-12',metric:'Gross contribution',value:'£1,980',basis:'Simulated estimate'},
  ],
  operations:[
    {id:'ops-01',service:'Nightly purge',state:'Review',detail:'Confirm execution and deletion evidence separately'},
    {id:'ops-02',service:'Amplify',state:'Healthy',detail:'Fictional deployment status'},
  ],
  privacy:[{id:'privacy-01',kind:'Account erasure',phase:'Supplier verification',state:'Pending'}],
  support:[{id:'support-01',category:'Account sign-in',priority:'Normal',state:'Open'}],
  waiting:[{id:'wait-01',joined:'2026-12-01',invitation:'Not invited'}],
};

Object.assign(fixtures,{
  actions:[
    {id:'fixture-purge',title:'Review supplier cleanup evidence',category:'Operations',priority:'high',owner:'Engineering'},
    {id:'fixture-incident',title:'Review unusual administrator sign-in',category:'Security',priority:'critical',owner:'Security'},
    {id:'fixture-finance',title:'Reconcile a delayed supplier statement',category:'Finance',priority:'normal',owner:'Finance'},
  ],
  compliance:[
    {id:'fixture-deletion',title:'Verify synthetic deletion outcomes',owner:'Engineering',due:'2026-12-04',state:'awaiting evidence',basis:'Internal review',source:'Fictional control',evidence:'Synthetic retention results'},
    {id:'fixture-vat',title:'Confirm filing dates with accountant',owner:'Finance',state:'awaiting evidence',basis:'Applicability and dates pending',source:'Fictional calendar'},
  ],
  evidence:[
    {id:'fixture-config',controls:'D04',environment:'Fictional',utc:'2026-12-04T09:00:00Z',status:'reviewed fixture',version:'v1',currentVersion:'v2'},
  ],
  policies:[{id:'fixture-retention',title:'Retention and deletion',version:'draft',state:'awaiting professional review',owner:'DPO'}],
  governance:[
    {id:'fixture-lens',feature:'Dentomic Lens',state:'awaiting professional review',reference:'123-criterion source; v1.1 scoring',restriction:'Independent approval before clinical release'},
    {id:'fixture-pa',feature:'Proactive PA',state:'offline browser verified',reference:'Fictional consultation-to-PDF workflow',restriction:'No sending without clinician confirmation'},
  ],
  review:[
    {id:'fixture-review-lens',title:'Adjudicate clinical reference cases',owner:'Clinical',state:'awaiting professional review',evidence:'30 fictional Lens cases'},
    {id:'fixture-review-terms',title:'Review customer terms',owner:'Legal',state:'awaiting professional review',evidence:'Terms draft'},
    {id:'fixture-review-ledger',title:'Resolve pending charges before smoke test',owner:'Finance',state:'awaiting evidence'},
  ],
  automationEvidence:{
    'service-health':{outcome:'observed',evidence:'Fictional health receipt'},
    'deletion-evidence':{outcome:'temporary failure'},
  },
});
