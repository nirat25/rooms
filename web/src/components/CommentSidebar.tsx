import React from "react";
import { Plus, X, Send, Check } from "lucide-react";
import { type Comment } from "htmlcollab-app/collab";

interface CommentSidebarProps {
  tourStep: number | null;
  isAddingComment: boolean;
  setIsAddingComment: (val: boolean) => void;
  selectedText: string;
  handleAddComment: (e: React.FormEvent) => void;
  commentText: string;
  setCommentText: (val: string) => void;
  commentFeedbackType: "approve" | "flag" | "needs" | "question" | null;
  setCommentFeedbackType: (val: "approve" | "flag" | "needs" | "question" | null) => void;
  comments: Comment[];
  selectedCommentId: string | null;
  setSelectedCommentId: (val: string | null) => void;
  replyDrafts: Record<string, string>;
  setReplyDrafts: (val: React.SetStateAction<Record<string, string>>) => void;
  handleAddReply: (e: React.FormEvent, commentId: string) => void;
  currentUser: { name: string; accountId: string; role: string } | null;
  handleResolveComment: (commentId: string) => void;
  canResolveComment: (comment: Comment) => boolean;
}

export default function CommentSidebar({
  tourStep, isAddingComment, setIsAddingComment, selectedText,
  handleAddComment, commentText, setCommentText, commentFeedbackType,
  setCommentFeedbackType, comments, selectedCommentId, setSelectedCommentId,
  replyDrafts, setReplyDrafts, handleAddReply, currentUser, handleResolveComment, canResolveComment
}: CommentSidebarProps) {
  return (
        <aside
          id="tour-right-collab"
          className={`pane-right-sidebar transition-all border-l border-slate-200 pl-6 ${
            tourStep === 3 ? "ring-4 ring-indigo-500 ring-offset-2 z-50 animate-pulse" : ""
          }`}
        >
          <div className="pane-right-sidebar-scroll flex flex-col gap-6">

          {/* Add-comment card, inline */}
          {isAddingComment && (
            <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.06)] animate-fade-in space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-indigo-700 flex items-center gap-1.5">
                  <Plus className="h-4 w-4" />
                  New comment
                </span>
                <button onClick={() => setIsAddingComment(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 rounded" aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>

              {selectedText && (
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-[13px] text-slate-600 leading-snug border-l-2 border-l-indigo-500">
                  <span className="font-semibold block text-[11px] text-slate-500 uppercase tracking-[0.06em] mb-1.5">Highlighted context</span>
                  <div className="italic truncate">"{selectedText}"</div>
                </div>
              )}

              <form onSubmit={handleAddComment} className="space-y-3">
                <div>
                  <textarea
                    required
                    data-testid="comment-body-input"
                    className="w-full p-3 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-700 placeholder-slate-400 font-sans text-slate-900"
                    placeholder="Write a comment… use @name to mention someone"
                    rows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <select
                    data-testid="comment-feedback-type"
                    value={commentFeedbackType || ""}
                    onChange={(e) => setCommentFeedbackType(e.target.value as any || null)}
                    className="flex-1 text-[13px] bg-white border border-slate-200 text-slate-700 rounded-lg px-2.5 py-1.5 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-700"
                  >
                    <option value="">General (no badge)</option>
                    <option value="question">❓ Question</option>
                    <option value="approve">🟢 Approval</option>
                    <option value="flag">🚩 Flag risk</option>
                    <option value="needs">📋 Needs data</option>
                  </select>
                  <button
                    type="submit"
                    data-testid="comment-submit-button"
                    className="bg-indigo-700 hover:bg-indigo-800 text-white py-1.5 px-4 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                  >
                    Post
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Comments panel */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.06)] flex flex-col flex-1 overflow-hidden min-h-[450px]">
            <div className="p-4 flex-1 overflow-y-auto max-h-[500px]">

              <div className="space-y-3">
                {comments.length === 0 ? (
                    <div className="text-center py-10 text-slate-500 text-[13px]">
                      No comments yet. Select text in the document to start a thread.
                    </div>
                  ) : (
                    comments.map((comment) => (
                      <div
                        key={comment.id}
                        id={`sidebar-comment-${comment.id}`}
                        data-testid="comment-item"
                        className={`p-4 rounded-lg border transition-colors cursor-pointer ${
                          selectedCommentId === comment.id
                            ? "bg-indigo-50 border-indigo-300"
                            : "bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300"
                        }`}
                        onClick={() => setSelectedCommentId(comment.id)}
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold text-slate-900">{comment.author}</span>
                            <span className="text-[11px] text-slate-500 font-medium">
                              {new Date(comment.createdAt).toLocaleTimeString([], {hour: "2-digit", minute:"2-digit"})}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            {/* Feedback badges */}
                            {comment.feedbackType === "needs" && (
                              <span className="bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">Needs data</span>
                            )}
                            {comment.feedbackType === "flag" && (
                              <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">Risk</span>
                            )}
                            {comment.feedbackType === "approve" && (
                              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">Approved</span>
                            )}
                            {comment.feedbackType === "question" && (
                              <span className="bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">Question</span>
                            )}
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border capitalize ${
                              comment.lifecycle === "resolved" ? "bg-slate-100 text-slate-500 border-slate-200" : "bg-indigo-50 text-indigo-700 border-indigo-200"
                            }`}>
                              {comment.lifecycle}
                            </span>
                          </div>
                        </div>

                        {comment.target.type === "text" && (
                          <div className="text-[12px] text-slate-500 italic bg-slate-50 p-2 rounded-lg border border-slate-200 mb-3 truncate border-l-2 border-l-indigo-500">
                            "{comment.target.quote}"
                          </div>
                        )}

                        <p className="text-[14px] text-slate-700 leading-relaxed font-sans">{comment.body}</p>

                        {/* Replies */}
                        {comment.replies.length > 0 && (
                          <div className="mt-4 pl-3 border-l-2 border-slate-200 space-y-3">
                            {comment.replies.map((reply: any) => (
                              <div key={reply.id} className="text-sm">
                                <div className="flex items-center gap-2 text-[11px] mb-1">
                                  <span className="font-semibold text-slate-900">{reply.author}</span>
                                  <span className="text-slate-500 font-medium">
                                    {new Date(reply.ts).toLocaleTimeString([], {hour: "2-digit", minute:"2-digit"})}
                                  </span>
                                </div>
                                <p className="text-slate-600 font-sans leading-relaxed text-[13px]">{reply.body}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Reply form */}
                        {selectedCommentId === comment.id && (
                          <div className="mt-4 pt-3 border-t border-slate-200 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
                            <form onSubmit={(e) => handleAddReply(e, comment.id)} className="flex items-center gap-2">
                              <input
                                type="text"
                                className="flex-1 p-2 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-700 font-sans text-slate-900 placeholder-slate-400"
                                placeholder="Write a reply…"
                                value={replyDrafts[comment.id] || ""}
                                onChange={(e) => setReplyDrafts(prev => ({ ...prev, [comment.id]: e.target.value }))}
                              />
                              <button
                                type="submit"
                                className="p-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                                aria-label="Send reply"
                              >
                                <Send className="h-3.5 w-3.5" />
                              </button>
                            </form>

                            {/* Resolve status button */}
                            {currentUser && canResolveComment(comment) && (
                              <button
                                onClick={() => handleResolveComment(comment.id)}
                                className="text-[12px] text-indigo-700 hover:text-indigo-800 font-semibold self-start flex items-center gap-1.5 cursor-pointer bg-indigo-50 px-2 py-1 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                              >
                                <Check className="h-3.5 w-3.5" />
                                {comment.lifecycle === "open" ? "Mark resolved" : "Reopen thread"}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
            </div>
          </div>
          </div> {/* Closing pane-right-sidebar-scroll */}
        </aside>
  );
}
