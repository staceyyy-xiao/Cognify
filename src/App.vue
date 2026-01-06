<script setup>
import { ref, nextTick, computed } from 'vue'
import axios from 'axios'
import MarkdownIt from 'markdown-it'
import mermaid from 'mermaid'


const API_KEY = import.meta.env.VITE_DIFY_API_KEY

// 初始化库
const md = new MarkdownIt({ html: true, linkify: true, typographer: true })
mermaid.initialize({ startOnLoad: false, theme: 'neutral' })

// 状态变量
const fileInput = ref(null)
const isLoading = ref(false)
const statusText = ref('等待上传文件...')
const contentOverview = ref('') 
const contentMindmapCode = ref('') 
const contentCards = ref('') 
const contentQuiz = ref('') 
const mindmapContainer = ref(null)

// === 2. 风格配置 (保持不变) ===
const currentTheme = ref('fusion') 

const themeConfig = computed(() => {
  switch(currentTheme.value) {
    case 'notion':
      return {
        bg: 'bg-[#F7F7F5] text-[#37352F]',
        header: 'bg-white border-b border-gray-200',
        title: 'font-serif font-bold text-gray-800',
        card: 'bg-white border border-gray-200 rounded-sm shadow-sm',
        cardTitle: 'border-b border-gray-100 pb-2 mb-4 font-serif font-semibold text-gray-600',
        button: 'bg-black text-white px-4 py-2 rounded hover:bg-gray-800 transition',
        tag: 'bg-gray-100 text-gray-600 px-2 py-1 rounded text-xs',
        prose: 'prose prose-sm max-w-none prose-p:text-[#37352F]'
      }
    case 'pop':
      return {
        bg: 'bg-yellow-50 text-black',
        header: 'bg-yellow-300 border-b-4 border-black',
        title: 'font-black tracking-tighter uppercase italic',
        card: 'bg-white border-4 border-black rounded-xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]',
        cardTitle: 'bg-pink-400 text-white inline-block px-2 border-2 border-black -ml-2 -mt-2 mb-4 transform -rotate-1 font-black',
        button: 'bg-blue-500 text-white border-2 border-black px-6 py-2 font-bold shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition',
        tag: 'bg-yellow-300 border-2 border-black text-black px-2 py-0.5 font-bold text-xs',
        prose: 'prose prose-stone max-w-none prose-headings:font-black prose-strong:bg-yellow-200'
      }
    case 'fusion': 
      return {
        bg: 'bg-white text-slate-800',
        header: 'bg-white border-b-2 border-black sticky top-0 z-20',
        title: 'font-serif font-black tracking-tight text-black',
        card: 'bg-white border-2 border-black rounded-lg shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all duration-200',
        cardTitle: 'flex items-center gap-2 border-b-2 border-gray-100 pb-3 mb-4 font-bold text-lg',
        button: 'bg-black text-white border-2 border-black px-5 py-2 rounded-md font-bold hover:bg-yellow-300 hover:text-black transition-colors',
        tag: 'bg-purple-100 text-purple-700 border border-purple-200 px-2 py-0.5 rounded text-xs font-medium',
        prose: 'prose prose-slate max-w-none prose-headings:font-bold prose-a:text-blue-600 prose-strong:bg-yellow-100 prose-strong:px-1 prose-strong:rounded-sm'
      }
    default: return {}
  }
})

// === 3. 缩放逻辑 (保持不变) ===
const zoomState = ref({ scale: 1, x: 0, y: 0, isDragging: false, startX: 0, startY: 0 })
const handleWheel = (e) => {
  if (!contentMindmapCode.value) return
  e.preventDefault()
  const scaleBy = 1.1
  const direction = e.deltaY > 0 ? -1 : 1
  const newScale = direction > 0 ? zoomState.value.scale * scaleBy : zoomState.value.scale / scaleBy
  zoomState.value.scale = Math.min(Math.max(newScale, 0.1), 5)
}
const startDrag = (e) => {
  zoomState.value.isDragging = true
  zoomState.value.startX = e.clientX - zoomState.value.x
  zoomState.value.startY = e.clientY - zoomState.value.y
}
const onDrag = (e) => {
  if (!zoomState.value.isDragging) return
  zoomState.value.x = e.clientX - zoomState.value.startX
  zoomState.value.y = e.clientY - zoomState.value.startY
}
const stopDrag = () => { zoomState.value.isDragging = false }
const resetZoom = () => { zoomState.value = { scale: 1, x: 0, y: 0, isDragging: false, startX: 0, startY: 0 } }

// === 4. 业务逻辑 (保持不变) ===
const handleUpload = async () => {
  const file = fileInput.value.files[0]
  if (!file) return alert('请先选择文件！')
  isLoading.value = true
  statusText.value = '正在上传并分析...'
  contentOverview.value = ''
  contentMindmapCode.value = ''
  contentCards.value = ''
  contentQuiz.value = ''
  resetZoom() 
  
  try {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('user', 'user-123')
    const uploadRes = await axios.post('/api/files/upload', formData, { headers: { 'Authorization': API_KEY } })
    await startChat(uploadRes.data.id)
  } catch (error) {
    statusText.value = '出错: ' + error.message
    isLoading.value = false
  }
}

const startChat = async (fileId) => {
  const payload = {
    inputs: {}, query: "开始复习", response_mode: "streaming", user: "user-123",
    files: [{ type: "document", transfer_method: "local_file", upload_file_id: fileId }]
  }
  try {
    const response = await fetch('/api/chat-messages', {
      method: 'POST',
      headers: { 'Authorization': API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let fullText = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value)
      const lines = chunk.split('\n')
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.substring(6))
            if (data.event === 'message' || data.event === 'agent_message') {
              fullText += data.answer; parseSections(fullText)
            } else if (data.event === 'workflow_finished') {
              const finalOutput = data.data?.outputs?.answer
              if (finalOutput) { fullText = finalOutput; parseSections(fullText) }
            }
          } catch (e) {}
        }
      }
    }
    statusText.value = '生成完毕！'
    isLoading.value = false
    await renderMermaid()
  } catch (error) {
    statusText.value = '请求出错'
    isLoading.value = false
  }
}

const parseSections = (text) => {
  const headerMindmap = '## 🧠'; const headerCards = '## 📝'; const headerQuiz = '## 🎯'
  const idxMindmap = text.indexOf(headerMindmap); const idxCards = text.indexOf(headerCards); const idxQuiz = text.indexOf(headerQuiz)
  
  if (idxMindmap !== -1) {
    let rawOverview = text.substring(0, idxMindmap)
    contentOverview.value = rawOverview.replace('---SECTION_OVERVIEW---', '').replace('## 📖 0. 课前概览', '').trim()
    if (!contentOverview.value.startsWith('#')) contentOverview.value = '## 📖 课前概览\n' + contentOverview.value
  } else { contentOverview.value = text.replace('---SECTION_OVERVIEW---', '') }

  if (idxMindmap !== -1) {
    let rawMindmap = idxCards !== -1 ? text.substring(idxMindmap, idxCards) : text.substring(idxMindmap)
    contentMindmapCode.value = rawMindmap.replace('---SECTION_MINDMAP---', '').trim()
  }
  if (idxCards !== -1) {
    let rawCards = idxQuiz !== -1 ? text.substring(idxCards, idxQuiz) : text.substring(idxCards)
    contentCards.value = rawCards.replace('---SECTION_CARDS---', '').trim()
  }
  if (idxQuiz !== -1) {
    contentQuiz.value = text.substring(idxQuiz).replace('---SECTION_QUIZ---', '').trim()
  }
}

const renderMermaid = async () => {
  if (!contentMindmapCode.value) return
  const match = contentMindmapCode.value.match(/```mermaid([\s\S]*?)```/)
  let cleanCode = match ? match[1] : contentMindmapCode.value
  cleanCode = cleanCode.trim().replace(/<br>/g, '\n')
  await nextTick()
  if (mindmapContainer.value) {
    mindmapContainer.value.innerHTML = ''
    try {
      const { svg } = await mermaid.render('mermaid-' + Date.now(), cleanCode)
      mindmapContainer.value.innerHTML = svg
    } catch (err) { console.error(err) }
  }
}
</script>

<template>
  <div :class="['min-h-screen flex flex-col', themeConfig.bg]" 
       @mouseup="stopDrag" @mouseleave="stopDrag">
    
    <header :class="['px-8 py-5 flex items-center justify-between', themeConfig.header]">
      <div class="flex items-center gap-3">
        <div class="text-3xl">🎓</div>
        <h1 :class="['text-2xl', themeConfig.title]">Cognify <span class="text-yellow-500 text-sm align-top">PRO</span></h1>
      </div>
      
      <div class="hidden md:flex gap-1 bg-gray-100 p-1 rounded-md border border-gray-200">
        <button v-for="t in ['fusion', 'notion', 'pop']" :key="t" @click="currentTheme = t"
          :class="['px-3 py-1 text-xs font-bold rounded transition-all', currentTheme === t ? 'bg-white shadow-sm text-black' : 'text-gray-400 hover:text-gray-600']">
          {{ t.toUpperCase() }}
        </button>
      </div>

      <div class="flex items-center gap-4">
        <span class="text-sm font-mono text-gray-500 animate-pulse" v-if="isLoading">{{ statusText }}</span>
        <label class="cursor-pointer">
          <input type="file" ref="fileInput" class="hidden" @change="handleUpload"/>
          <span :class="themeConfig.button">📂 上传课件</span>
        </label>
      </div>
    </header>

    <main class="flex-1 p-6 md:p-8 h-[calc(100vh-88px)] overflow-hidden">
      <div v-if="contentOverview || isLoading" class="grid grid-cols-1 md:grid-cols-12 gap-6 h-full">
        
        <div class="md:col-span-4 flex flex-col gap-6 h-full overflow-hidden">
          <div :class="['flex flex-col p-6 h-1/2 overflow-hidden', themeConfig.card]">
            <h3 :class="themeConfig.cardTitle">
              <span class="bg-yellow-300 px-2 border-2 border-black rounded text-sm shadow-[2px_2px_0px_0px_black]">P1</span>
              <span>课前概览</span>
            </h3>
            <div :class="['flex-1 overflow-y-auto pr-2 custom-scrollbar', themeConfig.prose]" v-html="md.render(contentOverview)"></div>
          </div>
          
          <div :class="['flex flex-col p-6 h-1/2 overflow-hidden', themeConfig.card]">
            <h3 :class="themeConfig.cardTitle">
               <span class="bg-green-300 px-2 border-2 border-black rounded text-sm shadow-[2px_2px_0px_0px_black]">Quiz</span>
               <span>实战演练</span>
            </h3>
            <div :class="['flex-1 overflow-y-auto pr-2 custom-scrollbar', themeConfig.prose]" v-html="md.render(contentQuiz)"></div>
          </div>
        </div>

        <div class="md:col-span-5 h-full overflow-hidden">
          <div :class="['relative flex flex-col h-full overflow-hidden group', themeConfig.card]">
            <div class="absolute top-0 left-0 right-0 z-10 px-6 py-4 bg-white/90 backdrop-blur-sm border-b-2 border-gray-100 flex justify-between items-center">
               <h3 class="font-bold text-lg flex items-center gap-2">
                 <span class="bg-blue-300 px-2 border-2 border-black rounded text-sm shadow-[2px_2px_0px_0px_black]">MAP</span>
                 全景导图
               </h3>
               <div class="flex gap-1">
                 <button @click="zoomState.scale -= 0.2" class="w-8 h-8 flex items-center justify-center border-2 border-gray-200 rounded hover:bg-gray-100 font-bold">-</button>
                 <button @click="resetZoom" class="px-2 h-8 flex items-center justify-center border-2 border-gray-200 rounded hover:bg-gray-100 text-xs font-bold">{{ Math.round(zoomState.scale * 100) }}%</button>
                 <button @click="zoomState.scale += 0.2" class="w-8 h-8 flex items-center justify-center border-2 border-gray-200 rounded hover:bg-gray-100 font-bold">+</button>
               </div>
            </div>
            <div class="flex-1 bg-slate-50 relative overflow-hidden cursor-move"
                 @wheel="handleWheel" @mousedown="startDrag" @mousemove="onDrag">
                 <div ref="mindmapContainer" class="origin-center transition-transform duration-75 absolute top-1/2 left-1/2"
                      :style="{ transform: `translate(-50%, -50%) translate(${zoomState.x}px, ${zoomState.y}px) scale(${zoomState.scale})` }">
                    <p v-if="!contentMindmapCode" class="text-gray-400 font-mono mt-20">等待生成...</p>
                 </div>
            </div>
          </div>
        </div>

        <div class="md:col-span-3 h-full overflow-hidden">
           <div :class="['flex flex-col p-6 h-full overflow-hidden', themeConfig.card]">
            <h3 :class="themeConfig.cardTitle">
              <span class="bg-pink-300 px-2 border-2 border-black rounded text-sm shadow-[2px_2px_0px_0px_black]">P2</span>
              <span>核心考点</span>
            </h3>
            <div :class="['flex-1 overflow-y-auto pr-2 custom-scrollbar', themeConfig.prose]" v-html="md.render(contentCards)"></div>
          </div>
        </div>

      </div>

      <div v-else class="h-full flex flex-col items-center justify-center opacity-40 gap-4">
        <div class="text-8xl grayscale hover:grayscale-0 transition duration-500 cursor-default">🧢</div>
        <p class="font-serif italic text-xl">"Stay Hungry, Stay Foolish"</p>
      </div>
    </main>
  </div>
</template>

<style>
.custom-scrollbar::-webkit-scrollbar { width: 4px; }
.custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
.custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
.custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
</style>