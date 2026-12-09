import type { AuthProvider, Question, PublicQuestion, RpcArgs, RpcResult, NextQuestion } from './database-contracts.js';

const provider: AuthProvider = 'facebook';
const spelling: Question = {id:'q',type:'spelling',difficulty:2,category:'spelling',prompt:'P',explanation:'E',answer:'word'};
const args: RpcArgs<'lv_create_profile'> = {p_avatar:'fox',p_authorized:true};
const next: RpcArgs<'lv_next'> = {p_profile:'00000000-0000-0000-0000-000000000001',p_language:'ro'};
const result: RpcResult<'lv_visibility'> = null;
// @ts-expect-error unsupported provider
const badProvider: AuthProvider = 'twitter';
// @ts-expect-error a string is not a boolean
const badArgs: RpcArgs<'lv_create_profile'> = {p_avatar:'fox',p_authorized:'true'};
// @ts-expect-error invalid difficulty
const badQuestion: Question = {...spelling,difficulty:6};
// @ts-expect-error public questions may not disclose answers or explanations
const leakingQuestion: PublicQuestion = spelling;
// @ts-expect-error null is not a valid submission answer
const badAnswer: RpcArgs<'lv_submit'> = {p_profile:'uuid',p_session:'uuid',p_number:1,p_question:'q',p_answer:null};
function activeQuestion(value: NextQuestion): PublicQuestion | null {
 return value.finished===true ? null : value.question;
}
void [provider,args,next,result,badProvider,badArgs,badQuestion,leakingQuestion,badAnswer,activeQuestion];
