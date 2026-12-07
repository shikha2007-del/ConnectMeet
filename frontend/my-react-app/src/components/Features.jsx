const features = [
    {
        icon: "🎥",
        title: "HD Video Calling",
        description: "Communicate face-to-face through real-time video and audio."
    },
    {
        icon: "💬",
        title: "Live Chat",
        description: "Exchange messages with meeting participants instantly."
    },
    {
        icon: "🖥️",
        title: "Screen Sharing",
        description: "Share your screen and collaborate with your team."
    }
];

function Features() {
    return (
        <section className="px-6 md:px-16 py-16 bg-slate-900">
            <h2 className="text-3xl font-bold text-center mb-12">Everything You Need for Better Meetings</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {features.map((feature, index) => (
                    <div key={index} className="bg-slate-800 p-7 rounded-xl">
                        <div className="text-3xl mb-4">{feature.icon}</div>
                        <h3 className="text-xl font-semibold mb-3">{feature.title}</h3>
                        <p className="text-slate-400">{feature.description}</p>
                    </div>
                ))}
            </div>
        </section>
    )
}

export default Features