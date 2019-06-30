import {mkdirSync} from "node:fs";
import {launch} from "./http.ts";
mkdirSync(".runtime",{recursive:true});
const app=await launch(".runtime/auction.sqlite");
console.log("Auction lab",app.url);
process.once("SIGINT",()=>void app.close());
process.once("SIGTERM",()=>void app.close());
