// Template gallery (2026-12-16): ready-made boards, grouped by category like
// Trello's gallery. Our own templates (written for RohTre's kind of work and
// general team work), not copied from Trello. A template sets the board's
// lists and its cover photo (one of our Unsplash backgrounds, see board-bg.ts);
// labels and custom fields come from the usual defaults. Only the video
// templates use the Ready to publish gate and the 15-day Published list.
// Add more by adding entries here; the gallery and "Use template" pick them up.
import type { ListKind } from "@/lib/board-defaults";

export type TemplateCategory = { id: string; name: string; blurb: string; cover: string };
export type Template = {
  id: string;
  name: string;
  category: string;
  blurb: string;
  cover: string;               // background token, e.g. "p:ph-forest"
  lists: [string, ListKind?][];
  featured?: boolean;
};

const P = (id: string) => `p:${id}`;

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  { id: "video", name: "YouTube & Video", blurb: "Channels, Shorts, sponsors and edits", cover: P("ph-nightsea") },
  { id: "business", name: "Business", blurb: "Plans, meetings and decisions", cover: P("ph-view") },
  { id: "design", name: "Design", blurb: "Briefs, reviews and hand-offs", cover: P("ph-pastel") },
  { id: "education", name: "Education", blurb: "Courses, study and lessons", cover: P("ph-tree") },
  { id: "engineering", name: "Engineering", blurb: "Sprints, bugs and releases", cover: P("ph-milkyway") },
  { id: "marketing", name: "Marketing", blurb: "Campaigns, content and launches", cover: P("ph-desert") },
  { id: "hr", name: "HR & Operations", blurb: "Hiring, onboarding and policies", cover: P("ph-valley") },
  { id: "personal", name: "Personal", blurb: "Goals, habits and home", cover: P("ph-beach") },
  { id: "productivity", name: "Productivity", blurb: "Weekly planning and focus", cover: P("ph-alpine") },
  { id: "product", name: "Product management", blurb: "Roadmaps, research and feedback", cover: P("ph-violet") },
  { id: "project", name: "Project management", blurb: "Plans, milestones and risks", cover: P("ph-hills") },
  { id: "remote", name: "Remote work", blurb: "Async teams and stand-ups", cover: P("ph-clouds") },
  { id: "sales", name: "Sales", blurb: "Pipelines, deals and accounts", cover: P("ph-peaks") },
  { id: "support", name: "Support", blurb: "Tickets, FAQs and escalations", cover: P("ph-wave") },
  { id: "team", name: "Team management", blurb: "1:1s, OKRs and rituals", cover: P("ph-forest") },
];

const VIDEO: [string, ListKind?][] = [["Ideas"], ["Scripting"], ["Voice-over"], ["Editing"], ["Review"], ["Ready to publish", "ready"], ["Published", "done"]];

export const TEMPLATES: Template[] = [
  // YouTube & Video
  { id: "yt-pipeline", name: "YouTube video pipeline", category: "video", featured: true, cover: P("ph-nightsea"), lists: VIDEO,
    blurb: "The full RohTre flow: idea to published, with the Ready to publish gate." },
  { id: "yt-shorts", name: "Shorts factory", category: "video", featured: true, cover: P("ph-pastel"),
    lists: [["Hooks"], ["Scripted"], ["Recorded"], ["Edited"], ["Ready to publish", "ready"], ["Posted", "done"]],
    blurb: "Batch short videos: hook first, then record, edit and post on a rhythm." },
  { id: "yt-sponsors", name: "Sponsor deals", category: "video", cover: P("ph-desert"),
    lists: [["Leads"], ["Pitched"], ["Negotiating"], ["Contract signed"], ["Script approved"], ["Live"], ["Paid"]],
    blurb: "Track brand deals from first email to the invoice being paid." },
  { id: "yt-dubbing", name: "Dubbing and translation", category: "video", cover: P("ph-wave"),
    lists: [["To translate"], ["Translating"], ["Voice recording"], ["Mixing"], ["Quality check"], ["Uploaded"]],
    blurb: "Take a finished video into other languages, one language per card." },
  { id: "yt-thumbs", name: "Thumbnail A/B lab", category: "video", cover: P("ph-violet"),
    lists: [["Concepts"], ["Designing"], ["Ready to test"], ["Testing"], ["Winner"], ["Learnings"]],
    blurb: "Design thumbnail options, test them and keep what wins." },
  { id: "yt-podcast", name: "Podcast episodes", category: "video", cover: P("ph-milkyway"),
    lists: [["Guest ideas"], ["Booked"], ["Recorded"], ["Editing"], ["Show notes"], ["Published"]],
    blurb: "From booking a guest to the episode going live." },

  // Business
  { id: "biz-plan", name: "Business plan", category: "business", featured: true, cover: P("ph-view"),
    lists: [["Research"], ["Draft"], ["Numbers"], ["Review"], ["Final"]], blurb: "Write a plan section by section and get it reviewed." },
  { id: "biz-meetings", name: "Meeting agendas", category: "business", cover: P("ph-hills"),
    lists: [["Upcoming"], ["Agenda items"], ["Decisions"], ["Action items"], ["Done"]], blurb: "Agendas before, decisions and actions after." },
  { id: "biz-clients", name: "Client projects", category: "business", cover: P("ph-alpine"),
    lists: [["Enquiries"], ["Proposal sent"], ["In progress"], ["Client review"], ["Delivered"], ["Invoiced"]], blurb: "Every client job from enquiry to invoice." },
  { id: "biz-okr", name: "Quarterly goals", category: "business", cover: P("ph-peaks"),
    lists: [["Objectives"], ["Key results"], ["On track"], ["At risk"], ["Achieved"]], blurb: "Set the quarter's goals and see what is on track." },

  // Design
  { id: "des-requests", name: "Design requests", category: "design", featured: true, cover: P("ph-pastel"),
    lists: [["Requests"], ["Brief ready"], ["Designing"], ["Feedback"], ["Approved"], ["Delivered"]], blurb: "One place for every design ask, with feedback rounds." },
  { id: "des-brand", name: "Brand refresh", category: "design", cover: P("ph-violet"),
    lists: [["Audit"], ["Moodboards"], ["Concepts"], ["Refinement"], ["Guidelines"]], blurb: "From auditing the old look to a new brand guide." },
  { id: "des-ui", name: "UI design sprint", category: "design", cover: P("ph-clouds"),
    lists: [["Problems"], ["Sketches"], ["Wireframes"], ["Prototype"], ["User testing"], ["Hand-off"]], blurb: "A week from problem to tested prototype." },
  { id: "des-assets", name: "Asset library", category: "design", cover: P("ph-beach"),
    lists: [["Logos"], ["Templates"], ["Photos"], ["Icons"], ["Fonts"]], blurb: "Keep the team's approved assets easy to find." },

  // Education
  { id: "edu-course", name: "Online course build", category: "education", featured: true, cover: P("ph-tree"),
    lists: [["Outline"], ["Writing"], ["Recording"], ["Editing"], ["Published"]], blurb: "Plan, record and publish a course, lesson by lesson." },
  { id: "edu-study", name: "Study planner", category: "education", cover: P("ph-alpine"),
    lists: [["Topics"], ["This week"], ["Studying"], ["Revising"], ["Mastered"]], blurb: "Spread topics over weeks and track revision." },
  { id: "edu-lessons", name: "Lesson plans", category: "education", cover: P("ph-green"),
    lists: [["Ideas"], ["Planned"], ["Materials ready"], ["Taught"], ["Notes"]], blurb: "Prepare lessons and keep notes on how they went." },
  { id: "edu-research", name: "Research paper", category: "education", cover: P("ph-falls"),
    lists: [["Questions"], ["Sources"], ["Notes"], ["Drafting"], ["Editing"], ["Submitted"]], blurb: "From research question to a submitted paper." },

  // Engineering
  { id: "eng-sprint", name: "Sprint board", category: "engineering", featured: true, cover: P("ph-milkyway"),
    lists: [["Backlog"], ["Sprint"], ["In progress"], ["Code review"], ["Testing"], ["Done"]], blurb: "Classic two-week sprint with review and testing." },
  { id: "eng-bugs", name: "Bug tracker", category: "engineering", cover: P("ph-nightsea"),
    lists: [["Reported"], ["Confirmed"], ["Fixing"], ["Fixed, to verify"], ["Closed"]], blurb: "Report, confirm, fix and verify every bug." },
  { id: "eng-release", name: "Release checklist", category: "engineering", cover: P("ph-pines"),
    lists: [["Planned"], ["Building"], ["Staging"], ["Release candidate"], ["Shipped"]], blurb: "Move each release safely from plan to production." },
  { id: "eng-incidents", name: "Incident reviews", category: "engineering", cover: P("ph-peaks"),
    lists: [["Open incidents"], ["Investigating"], ["Mitigated"], ["Post-mortem"], ["Follow-ups"]], blurb: "Handle outages and learn from them." },

  // Marketing
  { id: "mkt-calendar", name: "Content calendar", category: "marketing", featured: true, cover: P("ph-desert"),
    lists: [["Ideas"], ["Writing"], ["Design"], ["Scheduled"], ["Published"]], blurb: "Plan posts across channels and see what is scheduled." },
  { id: "mkt-launch", name: "Product launch", category: "marketing", cover: P("ph-peaks"),
    lists: [["Pre-launch"], ["Assets"], ["Launch week"], ["Post-launch"], ["Results"]], blurb: "Everything for a launch, before, during and after." },
  { id: "mkt-campaign", name: "Ad campaigns", category: "marketing", cover: P("ph-violet"),
    lists: [["Briefs"], ["Creative"], ["Running"], ["Optimising"], ["Wrapped"]], blurb: "Run paid campaigns from brief to wrap report." },
  { id: "mkt-social", name: "Social media posts", category: "marketing", cover: P("ph-pastel"),
    lists: [["Ideas"], ["Drafts"], ["Approved"], ["Scheduled"], ["Posted"]], blurb: "Drafts, approvals and a steady posting schedule." },

  // HR & Operations
  { id: "hr-hiring", name: "Hiring pipeline", category: "hr", featured: true, cover: P("ph-valley"),
    lists: [["Applied"], ["Screening"], ["Interview"], ["Task"], ["Offer"], ["Hired"]], blurb: "Follow every candidate from application to offer." },
  { id: "hr-onboarding", name: "New hire onboarding", category: "hr", cover: P("ph-green"),
    lists: [["Before day one"], ["First day"], ["First week"], ["First month"], ["Settled in"]], blurb: "Help a new person start strong, step by step." },
  { id: "hr-policies", name: "Policies and handbook", category: "hr", cover: P("ph-hills"),
    lists: [["To write"], ["Drafting"], ["Legal review"], ["Published"]], blurb: "Write, review and publish team policies." },
  { id: "hr-equipment", name: "Equipment and accounts", category: "hr", cover: P("ph-pines"),
    lists: [["Requested"], ["Ordered"], ["Set up"], ["Handed over"]], blurb: "Laptops, licences and logins for every person." },

  // Personal
  { id: "per-goals", name: "Personal goals", category: "personal", featured: true, cover: P("ph-beach"),
    lists: [["Someday"], ["This year"], ["This month"], ["Working on"], ["Achieved"]], blurb: "Big goals broken into this month's steps." },
  { id: "per-habits", name: "Habit tracker", category: "personal", cover: P("ph-falls"),
    lists: [["Habits"], ["This week"], ["Streaks"], ["Dropped"]], blurb: "Build habits one week at a time." },
  { id: "per-reading", name: "Reading list", category: "personal", cover: P("ph-tree"),
    lists: [["Want to read"], ["Reading"], ["Finished"], ["Favourites"]], blurb: "Books to read, now reading and loved." },
  { id: "per-trip", name: "Trip planner", category: "personal", cover: P("ph-alpine"),
    lists: [["Ideas"], ["Booked"], ["Packing"], ["Itinerary"], ["Memories"]], blurb: "From dream destination to packed bag." },

  // Productivity
  { id: "pro-week", name: "Weekly planner", category: "productivity", featured: true, cover: P("ph-alpine"),
    lists: [["Monday"], ["Tuesday"], ["Wednesday"], ["Thursday"], ["Friday"], ["Weekend"]], blurb: "Lay out the week, one list per day." },
  { id: "pro-gtd", name: "Getting things done", category: "productivity", cover: P("ph-clouds"),
    lists: [["Inbox"], ["Next actions"], ["Waiting for"], ["Someday"], ["Done"]], blurb: "Capture everything, then decide the next action." },
  { id: "pro-eisenhower", name: "Priority matrix", category: "productivity", cover: P("ph-wave"),
    lists: [["Urgent and important"], ["Important"], ["Urgent"], ["Neither"]], blurb: "Sort tasks by urgency and importance." },
  { id: "pro-focus", name: "Daily focus", category: "productivity", cover: P("ph-green"),
    lists: [["Today's three"], ["Later today"], ["Tomorrow"], ["Done today"]], blurb: "Three things that matter today, nothing more." },

  // Product management
  { id: "pm-roadmap", name: "Product roadmap", category: "product", featured: true, cover: P("ph-violet"),
    lists: [["Now"], ["Next"], ["Later"], ["Shipped"]], blurb: "Now, next, later: a roadmap anyone can read." },
  { id: "pm-feedback", name: "Customer feedback", category: "product", cover: P("ph-beach"),
    lists: [["New feedback"], ["Grouped"], ["Planned"], ["Shipped"], ["Won't do"]], blurb: "Collect feedback and turn it into decisions." },
  { id: "pm-research", name: "User research", category: "product", cover: P("ph-view"),
    lists: [["Questions"], ["Recruiting"], ["Interviews"], ["Insights"], ["Decisions"]], blurb: "Plan interviews and keep the insights." },
  { id: "pm-specs", name: "Feature specs", category: "product", cover: P("ph-milkyway"),
    lists: [["Ideas"], ["Writing spec"], ["Review"], ["Ready to build"], ["Built"]], blurb: "From rough idea to a spec ready to build." },

  // Project management
  { id: "prj-simple", name: "Simple project board", category: "project", featured: true, cover: P("ph-hills"),
    lists: [["To do"], ["Doing"], ["Done"]], blurb: "Three lists. Works for almost anything." },
  { id: "prj-milestones", name: "Milestones plan", category: "project", cover: P("ph-peaks"),
    lists: [["Milestone 1"], ["Milestone 2"], ["Milestone 3"], ["Blocked"], ["Complete"]], blurb: "Group the work by milestone and spot blockers." },
  { id: "prj-risks", name: "Risks and issues", category: "project", cover: P("ph-pines"),
    lists: [["Risks"], ["Issues"], ["Mitigating"], ["Resolved"]], blurb: "Keep risks visible before they become issues." },
  { id: "prj-event", name: "Event planning", category: "project", cover: P("ph-desert"),
    lists: [["Ideas"], ["Venue and date"], ["Bookings"], ["Promotion"], ["On the day"], ["After"]], blurb: "Plan an event from venue to thank-you notes." },

  // Remote work
  { id: "rem-standup", name: "Async stand-up", category: "remote", featured: true, cover: P("ph-clouds"),
    lists: [["Yesterday"], ["Today"], ["Blockers"], ["Shout-outs"]], blurb: "A daily stand-up without the meeting." },
  { id: "rem-handbook", name: "Remote team handbook", category: "remote", cover: P("ph-tree"),
    lists: [["How we work"], ["Tools"], ["Meetings"], ["Time off"], ["FAQs"]], blurb: "How the team works when nobody shares an office." },
  { id: "rem-timezones", name: "Hand-off board", category: "remote", cover: P("ph-nightsea"),
    lists: [["To hand off"], ["Picked up"], ["Needs answer"], ["Closed"]], blurb: "Pass work cleanly across time zones." },
  { id: "rem-retro", name: "Team retrospective", category: "remote", cover: P("ph-wave"),
    lists: [["Went well"], ["To improve"], ["Ideas"], ["Actions"]], blurb: "Look back together and agree what to change." },

  // Sales
  { id: "sal-pipeline", name: "Sales pipeline", category: "sales", featured: true, cover: P("ph-peaks"),
    lists: [["Leads"], ["Contacted"], ["Demo"], ["Proposal"], ["Won"], ["Lost"]], blurb: "See every deal and where it stands." },
  { id: "sal-accounts", name: "Account management", category: "sales", cover: P("ph-view"),
    lists: [["Onboarding"], ["Active"], ["Renewal due"], ["At risk"], ["Renewed"]], blurb: "Look after accounts and catch renewals early." },
  { id: "sal-outreach", name: "Outreach tracker", category: "sales", cover: P("ph-valley"),
    lists: [["To contact"], ["Emailed"], ["Followed up"], ["Replied"], ["Meeting set"]], blurb: "Cold outreach with clear follow-ups." },
  { id: "sal-partners", name: "Partnerships", category: "sales", cover: P("ph-falls"),
    lists: [["Ideas"], ["Talking"], ["Agreed"], ["Live"], ["Review"]], blurb: "Find, agree and run partnerships." },

  // Support
  { id: "sup-tickets", name: "Support tickets", category: "support", featured: true, cover: P("ph-wave"),
    lists: [["New"], ["Assigned"], ["Waiting on customer"], ["Resolved"]], blurb: "Every request answered, nothing forgotten." },
  { id: "sup-faq", name: "Help centre articles", category: "support", cover: P("ph-beach"),
    lists: [["Questions asked"], ["Writing"], ["Review"], ["Published"]], blurb: "Turn repeated questions into help articles." },
  { id: "sup-escalations", name: "Escalations", category: "support", cover: P("ph-pines"),
    lists: [["Escalated"], ["With engineering"], ["Fix ready"], ["Customer told"]], blurb: "Track hard cases until the customer hears back." },
  { id: "sup-qa", name: "Quality checks", category: "support", cover: P("ph-green"),
    lists: [["To review"], ["Reviewed"], ["Coaching"], ["Done"]], blurb: "Review replies and coach the team." },

  // Team management
  { id: "team-1on1", name: "1:1 meetings", category: "team", featured: true, cover: P("ph-forest"),
    lists: [["Topics"], ["Discussed"], ["Actions"], ["Follow up"]], blurb: "Keep 1:1 topics and promises in one place." },
  { id: "team-okr", name: "Team OKRs", category: "team", cover: P("ph-alpine"),
    lists: [["Objectives"], ["Key results"], ["Progress"], ["Done"]], blurb: "Team goals with measurable results." },
  { id: "team-rituals", name: "Team rituals", category: "team", cover: P("ph-clouds"),
    lists: [["Weekly"], ["Monthly"], ["Quarterly"], ["Ideas"]], blurb: "The meetings and habits that keep the team healthy." },
  { id: "team-skills", name: "Skills and growth", category: "team", cover: P("ph-tree"),
    lists: [["Skills to grow"], ["Learning"], ["Practising"], ["Strong"]], blurb: "Plan growth for each person on the team." },
];

export function findTemplate(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}
