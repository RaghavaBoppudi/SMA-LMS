// SMELearn prototype · Seed data and demo state
// ---------------- data ----------------
const STU=["Emily Chen","Kevin Nguyen","Aisha Patel","Omar Haddad","Mei Lin","Rahul Sharma","Lucas Silva","Zara Ahmed","Noah Kim","Ana Lopez"];
const COLORS=[1,2,3,4,5,6,7,8].map(i=>`var(--tag-${i})`); // values live in css/theme.css
const initial=()=>({
 role:"student",signedIn:false,onboarded:false,
 me:{student:{name:"Emily Chen",email:"emily.chen@gmail.com",phone:"",tz:"America/New_York"},grader:{name:"Arjun Mehta",email:"arjun.m@gmail.com"},instructor:{name:"Priya Raman",email:"priya.r@gmail.com"},admin:{name:"Meera Joshi",email:"admin@smatech.example"}},
 prefs:{gradeMail:true,remind:"60",digest:true,daily:true},
 courses:[
  {id:"ml7",name:"AI/ML Batch 7",domain:"AI/ML",inst:"Priya Raman",dates:"16 Nov – 5 Feb",seats:40,status:"running",sched:"Mon–Fri · 9:30 PM IST",zoom:"https://zoom.us/j/8812004417",desc:"Python, statistics, classical ML and a capstone. Evening US time."},
  {id:"ml6",name:"AI/ML Batch 6",domain:"AI/ML",inst:"Priya Raman",dates:"14 Sep – 4 Dec",seats:40,status:"closed",sched:"Mon–Fri · 9:30 PM IST",zoom:"",desc:""},
  {id:"sql2",name:"SQL Batch 2",domain:"SQL",inst:"Karan Das",dates:"4 Jan – 26 Mar",seats:30,status:"open",sched:"Mon–Thu · 8:30 PM IST",zoom:"",desc:"Queries, joins, window functions and query tuning on PostgreSQL."},
  {id:"de1",name:"Data Engineering 1",domain:"Data Engineering",inst:"Karan Das",dates:"11 Jan – 2 Apr",seats:40,status:"open",sched:"Mon–Fri · 9:30 PM IST",zoom:"",desc:"Pipelines, Spark and orchestration, ending with a deployed project."},
  {id:"ml8",name:"AI/ML Batch 8",domain:"AI/ML",inst:"Priya Raman",dates:"8 Feb – 30 Apr",seats:40,status:"open",sched:"Mon–Fri · 9:30 PM IST",zoom:"",desc:"The next AI/ML cohort. Same curriculum."},
  {id:"py3",name:"Python Basics 3",domain:"Python",inst:"Karan Das",dates:"4 Jan – 12 Feb",seats:30,status:"open",sched:"Tue & Thu · 9:00 PM IST",zoom:"",desc:"A gentle start for people new to programming."},
  {id:"web1",name:"Web Foundations 1",domain:"Web",inst:"Karan Das",dates:"18 Jan – 9 Apr",seats:25,status:"open",sched:"Mon–Fri · 8:30 PM IST",zoom:"",desc:"HTML, CSS and JavaScript from first principles."}],
 roster:{ml7:STU.slice(),ml6:STU.slice(1,9),sql2:Array(12).fill(0).map((_,i)=>"Student "+(i+1)),de1:Array(28).fill(0).map((_,i)=>"Student "+(i+1)),ml8:[],py3:Array(29).fill(0).map((_,i)=>"Student "+(i+1)),web1:Array(25).fill(0).map((_,i)=>"Student "+(i+1))},
 enroll:{py3:"requested"},
 requests:{ml7:[{n:"Diego Ramos",e:"diego.r@gmail.com",tz:"Central",w:"2 h ago"},{n:"Hana Sato",e:"hana.sato@gmail.com",tz:"Pacific",w:"1 day ago"},{n:"Ivan Petrov",e:"ivan.p@gmail.com",tz:"Eastern",w:"1 day ago"}]},
 graders:{ml7:["Arjun Mehta","Sara Iyer"]},
 assign:[
  {id:"a2",c:"ml7",title:"Week 2: NumPy basics",due:"Wed 2 Dec",past:true,pts:100,types:["ipynb","py"],gr:["Arjun Mehta"],rub:[["Correctness",40],["Code quality",30],["Write-up",30]],late:"accept",text:"Vectorise the three loops in the starter notebook and explain the speed-up you measured."},
  {id:"a3",c:"ml7",title:"Week 3: Exploratory data analysis",due:"Wed 9 Dec",past:true,pts:100,types:["ipynb","csv"],gr:["Arjun Mehta","Sara Iyer"],rub:[["Correct analysis",40],["Code quality",30],["Write-up",30]],late:"accept",text:"Explore the housing dataset. Show three findings with a chart each and a short written summary."},
  {id:"a4",c:"ml7",title:"Week 4: Linear regression from scratch",due:"Wed 16 Dec",past:false,pts:100,types:["ipynb","py","csv","zip"],gr:["Arjun Mehta"],rub:[["Correctness",40],["Code quality",30],["Write-up",30]],late:"accept",text:"Implement gradient descent in a notebook, then compare your result with scikit-learn’s LinearRegression on the same data."},
  {id:"a5",c:"ml7",title:"Capstone milestone 1: Proposal",due:"Mon 21 Dec",past:false,pts:50,types:["pdf","docx"],gr:["Sara Iyer"],rub:[["Problem and data",20],["Approach",20],["Clarity",10]],late:"block",text:"One page: the problem, the dataset you will use, and how you will measure success."}],
 subs:{},
 sessions:{ml7:[{id:"s1",d:"Sat 12 Dec",t:"9:30 PM",topic:"Pandas groupby and merges",st:"today"},{id:"s2",d:"Mon 14 Dec",t:"9:30 PM",topic:"Feature scaling",st:""},{id:"s3",d:"Tue 15 Dec",t:"9:30 PM",topic:"Regularisation",st:""},{id:"s4",d:"Wed 16 Dec",t:"9:30 PM",topic:"Model evaluation",st:""},{id:"s5",d:"Fri 25 Dec",t:"9:30 PM",topic:"Holiday",st:"cancelled"}]},
 files:{ml7:[{n:"Week 3 slides.pdf",k:"pdf",s:"2.1 MB",w:"2 days ago"},{n:"Recording – Ensembles.mp4",k:"mp4",s:"410 MB",w:"3 days ago"},{n:"Syllabus.pdf",k:"pdf",s:"340 KB",w:"16 Nov"}]},
 ann:[{c:"ml7",t:"No class on 25 December",b:"Batch 7 resumes on 28 December at the usual time. Enjoy the break.",w:"3 h ago"},{c:"ml7",t:"Capstone proposals due 21 December",b:"Keep it to one page. I’ll review each proposal in the session on 22 December.",w:"2 days ago"}],
 invitee:null,
 users:[{n:"Priya Raman",e:"priya.r@gmail.com",r:"Instructor",s:"Active"},{n:"Karan Das",e:"karan.das@gmail.com",r:"Instructor",s:"Active"},{n:"Arjun Mehta",e:"arjun.m@gmail.com",r:"Grader",s:"Active"},{n:"Sara Iyer",e:"sara.iyer@gmail.com",r:"Grader",s:"Active"},...STU.map(n=>({n,e:n.toLowerCase().replace(/[^a-z]+/g,".")+"@gmail.com",r:"Student",s:"Active"})),{n:"",e:"new.instructor@gmail.com",r:"Instructor",s:"Invited",w:"5 days ago",x:"14 Dec"}],
 settings:{drive:true,retention:"90",maxsize:"20",approval:true},
 audit:[{w:"2 h ago",k:"Grades",t:"Priya Raman approved 6 grades",d:"Week 2: NumPy basics · AI/ML Batch 7"},{w:"1 day ago",k:"Roles",t:"Meera Joshi made Sara Iyer a grader",d:""},{w:"1 day ago",k:"Grades",t:"Priya Raman changed Kevin Nguyen’s grade 58 → 62",d:"Week 2: NumPy basics"},{w:"3 days ago",k:"Enrollments",t:"Priya Raman approved 2 students",d:"AI/ML Batch 7"}]
});
let st=initial();
const sk=(a,n)=>a+"|"+n;
const seedSubs=()=>{
 const S=st.subs,f=(a,n,o)=>S[sk(a,n)]=Object.assign({files:[],at:"",late:false,status:"submitted",score:null,rub:[],fb:"",by:null,held:null},o);
 const nb=n=>[{n:"notebook.ipynb",s:"1.4 MB",k:"ipynb"}];
 STU.forEach((n,i)=>{if(n!=="Noah Kim")f("a2",n,{files:nb(n),at:"2 Dec",status:"approved",score:[90,70,95,82,88,91,77,85,0,80][i],by:"Arjun Mehta",fb:"Well structured."})});
 f("a3","Emily Chen",{files:[{n:"eda.ipynb",s:"2.2 MB",k:"ipynb"},{n:"housing.csv",s:"640 KB",k:"csv"}],at:"9 Dec",status:"approved",score:86,rub:[35,25,26],by:"Arjun Mehta",fb:"Clear plots. Add a short summary at the top."});
 f("a3","Kevin Nguyen",{files:[{n:"kevin_eda.ipynb",s:"1.9 MB",k:"ipynb"}],at:"10 Dec",late:true});
 f("a3","Aisha Patel",{files:[{n:"analysis.ipynb",s:"2.8 MB",k:"ipynb"},{n:"data.csv",s:"640 KB",k:"csv"}],at:"8 Dec",held:"Sara Iyer"});
 f("a3","Omar Haddad",{files:[{n:"eda_omar.ipynb",s:"1.2 MB",k:"ipynb"}],at:"9 Dec"});
 f("a3","Mei Lin",{files:[{n:"mei_eda.ipynb",s:"2.0 MB",k:"ipynb"}],at:"9 Dec",status:"draft",score:78,rub:[30,24,24],by:"Arjun Mehta",fb:"Good charts; the third finding needs evidence."});
 f("a3","Rahul Sharma",{files:[{n:"eda.ipynb",s:"2.4 MB",k:"ipynb"}],at:"8 Dec",status:"draft",score:91,rub:[37,27,27],by:"Sara Iyer",fb:"Excellent write-up."});
 f("a3","Lucas Silva",{files:[{n:"lucas.ipynb",s:"1.7 MB",k:"ipynb"}],at:"9 Dec",status:"draft",score:84,rub:[34,25,25],by:"Sara Iyer",fb:"Solid."});
 f("a3","Zara Ahmed",{files:[{n:"zara_eda.ipynb",s:"2.1 MB",k:"ipynb"}],at:"7 Dec",status:"approved",score:88,rub:[36,26,26],by:"Arjun Mehta",fb:"Nice and tidy."});
 f("a3","Ana Lopez",{files:[{n:"ana.ipynb",s:"1.3 MB",k:"ipynb"},{n:"notes.zip",s:"3.1 MB",k:"zip"}],at:"9 Dec"});
 f("a4","Rahul Sharma",{files:[{n:"linreg.ipynb",s:"1.1 MB",k:"ipynb"},{n:"gd.py",s:"6 KB",k:"py"}],at:"14 Dec"});
 f("a4","Zara Ahmed",{files:[{n:"regression.ipynb",s:"1.6 MB",k:"ipynb"}],at:"12 Dec"});
};
seedSubs();

