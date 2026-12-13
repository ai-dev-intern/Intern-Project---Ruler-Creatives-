import { PageHeader } from '@/components/shared/ui'
import PostTasks from '@/features/post-tasks/PostTasks'

export default function BusinessStudio() {
  return (
    <div className="flow">
      <PageHeader
        title="Smart Content Studio"
        description="Keep your content ideas organized and move each one through your to-do list."
      />
      <section aria-label="Idea Bank" className="studio-idea-bank">
        <PageHeader
          title="Idea Bank"
          description="Keep promising topics close, then work through your next post ideas."
        />
        <PostTasks embedded />
      </section>
    </div>
  )
}
