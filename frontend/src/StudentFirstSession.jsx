import {ArrowRight} from 'lucide-react';

export default function StudentFirstSession(){
 return <section className="rd-first-session" aria-labelledby="first-session-title">
  <div className="rd-first-session-heading">
   <small>YOUR FIRST SESSION</small>
   <h2 id="first-session-title">Turn your skill into a next step.</h2>
   <p>Whether you are a student or freelancer, start small: find one relevant opportunity, understand why it fits, and decide what to do next.</p>
  </div>
  <div className="rd-first-session-steps">
   <article><i>01</i><div><b>Choose your skill</b><span>Tell us what you offer and where you want to work.</span></div></article>
   <article><i>02</i><div><b>Find a relevant opportunity</b><span>Review up to three results with a source, freshness, and a clear match reason—not a random contact list.</span></div></article>
   <article><i>03</i><div><b>Save one and move forward</b><span>Draft a personal message, set a reminder, and keep the next action visible.</span></div></article>
  </div>
  <a href="/start-free" className="rd-primary">Start your first search <ArrowRight size={15}/></a>
 </section>;
}
