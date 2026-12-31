// Words that show a capitalised phrase is not a person's name. A missed name is fine;
// a made-up one is not, so this list errs toward rejecting.
const WORDS = `
a about account acquisition all an and announced apply are area as at bay be beach benefits board brand build
business by careers center centre chief city cloud coach commerce company content corp corporation customer data
dear department design desk development digital director division email engineer engineering enterprise
executive experience finance for foundation from global google group head health healthcare here hiring hr human
hybrid inc information labs lake lead leader leadership learning legal limited llc location manager management
marketing media mobile more network new now of office officer on onsite operations or our park partner partners
people platform policy president principal product program project recruiter recruiting recruitment relations
remote research resources role sales san santa science security senior service services software solutions
springs staff strategy studio success support systems talent tbd team tech technologies technology the their
to us user valley vice vp we with workspace you your york angeles los francisco fort north south east west
january february march april may june july august september october november december
monday tuesday wednesday thursday friday saturday sunday microsoft apple amazon meta figma slack zoom linkedin
`;

export const NOT_A_NAME: ReadonlySet<string> = new Set(WORDS.trim().split(/\s+/));
